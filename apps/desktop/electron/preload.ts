import { contextBridge, ipcRenderer, webFrame, webUtils } from 'electron'

import { unwrapCloudSignInIpc } from '../../shared/src/cloud-signin-ipc'

import type { DesktopDefaultProfileChange, DesktopProfileRoute } from './desktop-profile'
import type { GatewayServiceBridge, GatewayServiceStatus } from './gateway-service-types'
import type { HudModifierApi, HudModifierStatus } from './hud-modifier-types'
import { customWindowControlsEnabled } from './window-controls'

// Which translucency the OS can back. Asked synchronously because the renderer
// needs it before its first paint, and answered by main because deciding it
// needs `os.release()` — a sandboxed preload may only require electron, events,
// timers and url, so importing node:os here throws before contextBridge runs
// and takes the ENTIRE bridge down with it (window.synapseDesktop undefined =>
// "Desktop IPC bridge is unavailable"). No reply means no glass, which degrades
// to an ordinary opaque window rather than a page thinned over nothing.
const translucencySupport = ipcRenderer.sendSync('synapse:translucency:support')
const hudWindowing = ipcRenderer.sendSync('synapse:hud:windowing')
const hudNativeDrag = hudWindowing?.nativeDrag === true

const launchFlags: { localModels?: boolean; assumeFreshInstall?: boolean; launchId?: string } | undefined =
  ipcRenderer.sendSync('synapse:feature-flags')

// Local, sanitized skin payload for the first renderer theme paint. This does
// not wait on `gateway.ready`, so an unreachable remote primary cannot force
// the built-in palette over the skin configured on this machine.
const localSkin = ipcRenderer.sendSync('synapse:skin:local')

// This machine's UI preferences store (#145213), read before the first paint so
// a preference set in another window or in this machine's Webapp paints at once.
const uiPreferencesSnapshot = ipcRenderer.sendSync('synapse:ui-preferences:snapshot')

contextBridge.exposeInMainWorld('synapseDesktop', {
  glassSupported: translucencySupport?.glass === true,
  translucencySupported: translucencySupport?.translucency === true,
  // Launch-flag fact: the app was started with --local, so the renderer may
  // show the local-models surfaces. Static for the window's lifetime.
  localModelsEnabled: launchFlags?.localModels === true,
  // Dev-only launch fact: an unpackaged app started with --fresh-install, so
  // onboarding treats this launch as a fresh install. Always false when packaged.
  assumeFreshInstall: launchFlags?.assumeFreshInstall === true,
  // This app launch's id: the same in every window until the app quits.
  launchId: typeof launchFlags?.launchId === 'string' ? launchFlags.launchId : undefined,
  localSkin: localSkin && typeof localSkin === 'object' ? localSkin : null,
  uiPreferences: {
    snapshot: uiPreferencesSnapshot && typeof uiPreferencesSnapshot === 'object' ? uiPreferencesSnapshot : null,
    read: () => ipcRenderer.invoke('synapse:ui-preferences:read'),
    write: payload => ipcRenderer.invoke('synapse:ui-preferences:write', payload),
    onChanged: callback => {
      const listener = (_event, snapshot) => callback(snapshot)
      ipcRenderer.on('synapse:ui-preferences:changed', listener)

      return () => ipcRenderer.removeListener('synapse:ui-preferences:changed', listener)
    }
  },
  getConnection: (profile, opts) => ipcRenderer.invoke('synapse:connection', profile, opts).then(unwrapCloudSignInIpc),
  // Loopback origin that hosts YouTube's player for the file:// renderer.
  getEmbedHostOrigin: () => ipcRenderer.invoke('synapse:embed-host:origin'),
  // Registry-scoped backend resolution: { connectionId, profile } → descriptor.
  getConnectionFor: payload => ipcRenderer.invoke('synapse:connection:for', payload).then(unwrapCloudSignInIpc),
  getProfileRoutes: (profiles, connectionId) =>
    ipcRenderer.invoke('synapse:plugin-profile-routes', profiles, connectionId),
  relayOwnerId: () => ipcRenderer.invoke('synapse:relay-owner-id'),
  revalidateConnection: (opts?: { connectionId?: null | string; force?: boolean; primary?: boolean }) =>
    ipcRenderer.invoke('synapse:connection:revalidate', opts),
  getGatewayWsUrl: (profile, options) =>
    ipcRenderer
      .invoke('synapse:gateway:ws-url', profile, options?.wake ? { wake: true } : undefined)
      .then(unwrapCloudSignInIpc),
  // Registry-scoped fresh WS URL: { connectionId, profile } → result shape of
  // getGatewayWsUrl, minted against that connection's backend.
  getGatewayWsUrlFor: payload => ipcRenderer.invoke('synapse:gateway:ws-url-for', payload).then(unwrapCloudSignInIpc),
  // { connectionId, profile, pluginId, path } → one-use local plugin socket URL, null, or { refused: 'permission' }.
  getPluginWsUrl: payload => ipcRenderer.invoke('synapse:plugin:ws-url', payload),
  // Union agent roster across every registered connection.
  getAgentRoster: () => ipcRenderer.invoke('synapse:agents:roster'),
  openSessionWindow: (sessionId, opts) => ipcRenderer.invoke('synapse:window:openSession', sessionId, opts),
  openSessionInTerminal: (sessionId, opts) => ipcRenderer.invoke('synapse:window:openInTerminal', sessionId, opts),
  openWindow: (options?: DesktopProfileRoute) => ipcRenderer.invoke('synapse:window:openInstance', options),
  openBrowserWindow: tabId => ipcRenderer.invoke('synapse:window:openBrowser', tabId),
  windowRelay: {
    send: payload => ipcRenderer.send('synapse:window:relay', payload),
    onMessage: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:window:relay', listener)

      return () => ipcRenderer.removeListener('synapse:window:relay', listener)
    }
  },
  onBrowserPopoutClosed: callback => {
    const listener = (_event, tabId) => callback(tabId)
    ipcRenderer.on('synapse:browser-popout:closed', listener)

    return () => ipcRenderer.removeListener('synapse:browser-popout:closed', listener)
  },
  claimAmbientCue: key => ipcRenderer.invoke('synapse:ambient:claim', key),
  windowControls: {
    custom: customWindowControlsEnabled(),
    minimize: () => ipcRenderer.send('synapse:window-control', 'minimize'),
    toggleMaximize: () => ipcRenderer.send('synapse:window-control', 'toggle-maximize'),
    close: () => ipcRenderer.send('synapse:window-control', 'close')
  },
  wakeIndicator: {
    getState: () => ipcRenderer.invoke('synapse:wake-indicator:get'),
    setState: state => ipcRenderer.send('synapse:wake-indicator:set', state),
    onState: callback => {
      const listener = (_event, state) => callback(state)
      ipcRenderer.on('synapse:wake-indicator:state', listener)

      return () => ipcRenderer.removeListener('synapse:wake-indicator:state', listener)
    }
  },
  chatOnboarding: {
    size: mode => ipcRenderer.send('synapse:window:size', mode)
  },
  petOverlay: {
    // Main renderer → main process: window lifecycle + drag. `request` is
    // `{ bounds, screen }`; resolves with the screen bounds it actually used.
    open: request => ipcRenderer.invoke('synapse:pet-overlay:open', request),
    close: () => ipcRenderer.invoke('synapse:pet-overlay:close'),
    setBounds: bounds => ipcRenderer.send('synapse:pet-overlay:set-bounds', bounds),
    setIgnoreMouse: ignore => ipcRenderer.send('synapse:pet-overlay:ignore-mouse', ignore),
    // Flip the overlay focusable (and focus it) while the composer needs keys.
    setFocusable: focusable => ipcRenderer.send('synapse:pet-overlay:set-focusable', focusable),
    // Main renderer → overlay (forwarded by main): push the latest pet state.
    pushState: payload => ipcRenderer.send('synapse:pet-overlay:state', payload),
    // Overlay → main renderer (forwarded by main): pop back in / composer submit.
    control: payload => ipcRenderer.send('synapse:pet-overlay:control', payload),
    // Overlay subscribes to state pushes.
    onState: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:pet-overlay:state', listener)

      return () => ipcRenderer.removeListener('synapse:pet-overlay:state', listener)
    },
    // Main renderer subscribes to overlay control messages.
    onControl: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:pet-overlay:control', listener)

      return () => ipcRenderer.removeListener('synapse:pet-overlay:control', listener)
    }
  },
  // HUD mode: the chrome-free floating chat. A full app renderer (own gateway)
  // sized as a floating bar, so it mounts the real composer. Main owns the
  // window; `onChanged` keeps every window's toggle truthful.
  hud: {
    nativeDrag: hudNativeDrag,
    windowing: {
      clientPlacement: hudWindowing?.clientPlacement !== false,
      controlDrag: hudWindowing?.controlDrag === true,
      nativeDrag: hudNativeDrag,
      solid: hudWindowing?.solid === true,
      workspaceTransfer: hudWindowing?.workspaceTransfer === true
    },
    open: request => ipcRenderer.invoke('synapse:hud:open', request),
    close: () => ipcRenderer.invoke('synapse:hud:close'),
    setIgnoreMouse: ignore => ipcRenderer.send('synapse:hud:ignore-mouse', ignore),
    beginMove: () => ipcRenderer.send('synapse:hud:begin-move'),
    endMove: () => ipcRenderer.send('synapse:hud:end-move'),
    moveBy: delta => ipcRenderer.send('synapse:hud:move-by', delta),
    setWorkspaceTransfer: transferring => ipcRenderer.send('synapse:hud:workspace-transfer', transferring),
    setBounds: bounds => ipcRenderer.send('synapse:hud:set-bounds', bounds),
    resetLayout: () => ipcRenderer.invoke('synapse:hud:reset-layout'),
    // Whether the band covers the window below the bar. Main pairs it with the
    // user's translucency setting to decide the native frost (macOS vibrancy /
    // Windows 11 DWM backdrop) — see hudFrostFor.
    setFrost: showing => ipcRenderer.invoke('synapse:hud:frost', showing),
    // The HUD tells main which session it is on; main hands that back to the
    // app window when the HUD closes, so the app can re-home onto it.
    setSession: sessionId => ipcRenderer.send('synapse:hud:session', sessionId),
    onGoto: callback => {
      const listener = (_event, sessionId) => callback(sessionId)
      ipcRenderer.on('synapse:hud:goto', listener)

      return () => ipcRenderer.removeListener('synapse:hud:goto', listener)
    },
    onChanged: callback => {
      const listener = (_event, state) => callback(state)
      ipcRenderer.on('synapse:hud:changed', listener)

      return () => ipcRenderer.removeListener('synapse:hud:changed', listener)
    },
    // Linux only, and silent elsewhere: where the cursor is, in page
    // coordinates, or null when it has left the window. Stands in for the
    // mousemove that `setIgnoreMouseEvents(true, { forward: true })` delivers on
    // macOS and Windows but not here.
    onCursor: callback => {
      const listener = (_event, point) => callback(point)
      ipcRenderer.on('synapse:hud:cursor', listener)

      return () => ipcRenderer.removeListener('synapse:hud:cursor', listener)
    },
    // Main's game-overlay watch: whether a fullscreen app (a game) is under
    // the HUD, so the renderer can step back to the low-opacity overlay
    // treatment while one owns the screen.
    onGameOverlay: callback => {
      const listener = (_event, state) => callback(state)
      ipcRenderer.on('synapse:hud:game-overlay', listener)

      return () => ipcRenderer.removeListener('synapse:hud:game-overlay', listener)
    }
  },
  hudModifier: {
    getSettings: () => ipcRenderer.invoke('synapse:hud-modifier:settings:get'),
    setEnabled: enabled => ipcRenderer.invoke('synapse:hud-modifier:settings:set', enabled),
    openPermissionSettings: () => ipcRenderer.invoke('synapse:hud-modifier:permission'),
    onStatus: callback => {
      const listener = (_event: Electron.IpcRendererEvent, status: HudModifierStatus) => callback(status)
      ipcRenderer.on('synapse:hud-modifier:status', listener)

      return () => ipcRenderer.removeListener('synapse:hud-modifier:status', listener)
    }
  } satisfies HudModifierApi,
  // macOS native screenshot gesture; captures require a main-issued request.
  screenshot:
    process.platform === 'darwin'
      ? {
          getSettings: () => ipcRenderer.invoke('synapse:screenshot:settings:get'),
          setEnabled: enabled => ipcRenderer.invoke('synapse:screenshot:settings:set', enabled),
          openPermissionSettings: kind => ipcRenderer.invoke('synapse:screenshot:permission', kind),
          capture: requestId => ipcRenderer.invoke('synapse:screenshot:capture', requestId),
          onStatus: callback => {
            const listener = (_event, status) => callback(status)
            ipcRenderer.on('synapse:screenshot:status', listener)

            return () => ipcRenderer.removeListener('synapse:screenshot:status', listener)
          },
          onRequest: callback => {
            const channel = 'synapse:screenshot:request'
            const listener = (_event, requestId) => callback(requestId)

            if (ipcRenderer.listenerCount(channel) === 0) {
              ipcRenderer.send('synapse:screenshot:subscribe', true)
            }

            ipcRenderer.on(channel, listener)

            return () => {
              ipcRenderer.removeListener(channel, listener)

              if (ipcRenderer.listenerCount(channel) === 0) {
                ipcRenderer.send('synapse:screenshot:subscribe', false)
              }
            }
          }
        }
      : undefined,
  // Quick Entry: the global-hotkey mini composer window. Main owns the OS
  // shortcut + the persisted preference; the quick window only captures text
  // and hands it back, and the primary renderer submits it through the normal
  // prompt path.
  quickEntry: {
    getSettings: () => ipcRenderer.invoke('synapse:quick-entry:settings:get'),
    setSettings: patch => ipcRenderer.invoke('synapse:quick-entry:settings:set', patch),
    // Invoke returns the delivery result so the draft is not lost (#85590).
    submit: payload => ipcRenderer.invoke('synapse:quick-entry:submit', payload),
    // Main cannot invoke the primary renderer, so it receives this ack (#85590).
    ackSubmit: (correlationId, result) => ipcRenderer.send('synapse:quick-entry:ack', { correlationId, result }),
    dismiss: () => ipcRenderer.send('synapse:quick-entry:dismiss'),
    // Quick window only: other apps' windows by name, capture of the one picked,
    // and dropping a captured image the user removed before sending.
    listWindows: () => ipcRenderer.invoke('synapse:quick-entry:windows'),
    captureWindow: choiceId => ipcRenderer.invoke('synapse:quick-entry:capture-window', choiceId),
    releaseWindow: attachmentId => ipcRenderer.invoke('synapse:quick-entry:release-window', attachmentId),
    // Primary renderer → main → quick window: gateway connection state + the
    // recent-session options the target picker offers. Main caches the latest
    // payload so a freshly spawned quick window starts from truth.
    pushState: payload => ipcRenderer.send('synapse:quick-entry:state', payload),
    // Quick window subscribes to those pushes.
    onState: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:quick-entry:state', listener)

      return () => ipcRenderer.removeListener('synapse:quick-entry:state', listener)
    },
    // Main → primary renderer: a submit captured by the quick window.
    onSubmit: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:quick-entry:submit', listener)

      return () => ipcRenderer.removeListener('synapse:quick-entry:submit', listener)
    },
    // Main → quick window: you were just summoned (reset draft + refocus).
    onShown: callback => {
      const listener = () => callback()
      ipcRenderer.on('synapse:quick-entry:shown', listener)

      return () => ipcRenderer.removeListener('synapse:quick-entry:shown', listener)
    },
    // Main → quick window: the outcome of a submit whose relay already timed
    // out. Delivery is now KNOWN — reconcile the unknown state instead of
    // leaving the user to resend a prompt that may already be delivered.
    onLateResult: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:quick-entry:late-result', listener)

      return () => ipcRenderer.removeListener('synapse:quick-entry:late-result', listener)
    }
  },
  getBootProgress: () => ipcRenderer.invoke('synapse:boot-progress:get'),
  getConnectionConfig: profile => ipcRenderer.invoke('synapse:connection-config:get', profile),
  transferSource: profile => ipcRenderer.invoke('synapse:transfer-source', profile),
  saveConnectionConfig: payload => ipcRenderer.invoke('synapse:connection-config:save', payload),
  applyConnectionConfig: payload => ipcRenderer.invoke('synapse:connection-config:apply', payload),
  testConnectionConfig: payload => ipcRenderer.invoke('synapse:connection-config:test', payload),
  // Plugin SDK host.setProfileBackend / clearProfileBackend: main confirms
  // natively before a plugin's backend serves, or stops serving, a profile.
  setProfileBackend: payload => ipcRenderer.invoke('synapse:profile-backend:set', payload),
  confirmSetProfileBackend: payload => ipcRenderer.invoke('synapse:profile-backend:confirm-set', payload),
  clearProfileBackend: payload => ipcRenderer.invoke('synapse:profile-backend:clear', payload),
  confirmClearProfileBackend: payload => ipcRenderer.invoke('synapse:profile-backend:confirm-clear', payload),
  // Opt-in OS-keychain encryption for stored gateway secrets (default off —
  // see secret-storage-policy.ts). get never touches the OS keychain.
  getSecretStorageEncryption: () => ipcRenderer.invoke('synapse:secret-storage:get'),
  setSecretStorageEncryption: (on: boolean) => ipcRenderer.invoke('synapse:secret-storage:set', on),
  // v2 multi-connection registry: named agent sources (local / remote / cloud / ssh).
  connections: {
    list: () => ipcRenderer.invoke('synapse:connections:list'),
    save: payload => ipcRenderer.invoke('synapse:connections:save', payload),
    remove: id => ipcRenderer.invoke('synapse:connections:remove', id),
    setPrimary: id => ipcRenderer.invoke('synapse:connections:set-primary', id),
    setLaunchMode: mode => ipcRenderer.invoke('synapse:connections:set-launch-mode', mode),
    setLastUsed: id => ipcRenderer.invoke('synapse:connections:set-last-used', id),
    test: id => ipcRenderer.invoke('synapse:connections:test', id),
    updateManaged: id => ipcRenderer.invoke('synapse:connections:update-managed', id),
    // Fan out `synapse update` to every eligible registered connection.
    // Optional excludeIds skips rows the caller updates through another path.
    updateAll: options => ipcRenderer.invoke('synapse:connections:update-all', options),
    // Registry lifecycle push (main → renderer): a connection was removed or
    // materially edited, so secondaries scoped to it must be disposed (and,
    // for edits, re-dialed at the new target).
    onChanged: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:connections:changed', listener)

      return () => ipcRenderer.removeListener('synapse:connections:changed', listener)
    }
  },
  sshConfigHosts: () => ipcRenderer.invoke('synapse:ssh-config:hosts'),
  sshResolveHost: host => ipcRenderer.invoke('synapse:ssh-config:resolve', host),
  probeConnectionConfig: remoteUrl => ipcRenderer.invoke('synapse:connection-config:probe', remoteUrl),
  // `options` lets a registry-editor draft sign in BEFORE it is saved: the
  // main process settles the draft's connection id up front so the login
  // window writes into the per-connection cookie jar the saved entry will
  // read (not the legacy shared jar an unsaved URL would fall back to).
  oauthLoginConnectionConfig: (remoteUrl, options) =>
    ipcRenderer.invoke('synapse:connection-config:oauth-login', remoteUrl, options),
  oauthLogoutConnectionConfig: remoteUrl => ipcRenderer.invoke('synapse:connection-config:oauth-logout', remoteUrl),
  // Synapse Cloud: one system-browser sign-in powers discovery + silent
  // per-agent sign-in (portal token exchange).
  cloud: {
    status: () => ipcRenderer.invoke('synapse:cloud:status'),
    login: () => ipcRenderer.invoke('synapse:cloud:login'),
    cancelLogin: () => ipcRenderer.invoke('synapse:cloud:login-cancel'),
    loginUrl: () => ipcRenderer.invoke('synapse:cloud:login-url'),
    logout: () => ipcRenderer.invoke('synapse:cloud:logout'),
    discover: () => ipcRenderer.invoke('synapse:cloud:discover'),
    agentSignIn: (dashboardUrl, agentId) => ipcRenderer.invoke('synapse:cloud:agent-sign-in', dashboardUrl, agentId)
  },
  profile: {
    getDefault: () => ipcRenderer.invoke('synapse:profile:default:get'),
    setDefault: (route: DesktopProfileRoute) => ipcRenderer.invoke('synapse:profile:default:set', route),
    onDefaultChanged: (callback: (route: DesktopProfileRoute | null, change?: DesktopDefaultProfileChange) => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        route: DesktopProfileRoute | null,
        change?: DesktopDefaultProfileChange
      ) => callback(route, change)
      ipcRenderer.on('synapse:profile:default:changed', listener)

      return () => ipcRenderer.removeListener('synapse:profile:default:changed', listener)
    },
    get: () => ipcRenderer.invoke('synapse:profile:get'),
    remember: name => ipcRenderer.invoke('synapse:profile:remember', name),
    importConnections: (record: Record<string, string>) =>
      ipcRenderer.invoke('synapse:profile:connections:import', record),
    rememberConnection: (connectionId: string, profile: string) =>
      ipcRenderer.invoke('synapse:profile:connections:remember', connectionId, profile),
    set: name => ipcRenderer.invoke('synapse:profile:set', name)
  },
  // Main answers with its envelope (apps/shared/src/cloud-signin-ipc.ts): the
  // remote body, a refused Cloud sign-in, or an expected 404 (which Electron
  // would otherwise log with a stack), each its own variant, never by shape.
  api: request => ipcRenderer.invoke('synapse:api', request).then(unwrapCloudSignInIpc),
  notify: payload => ipcRenderer.invoke('synapse:notify', payload),
  notifySupported: () => ipcRenderer.invoke('synapse:notify:supported'),
  claimStartupLatency: () => ipcRenderer.invoke('synapse:startup-latency:claim'),
  requestMicrophoneAccess: () => ipcRenderer.invoke('synapse:requestMicrophoneAccess'),
  readWindowBelow: () => ipcRenderer.invoke('synapse:window:readBelow'),
  readFileDataUrl: filePath => ipcRenderer.invoke('synapse:readFileDataUrl', filePath),
  readFileDataUrlForAttach: filePath => ipcRenderer.invoke('synapse:readFileDataUrlForAttach', filePath),
  dataUrlReadMax: {
    get: () => ipcRenderer.invoke('synapse:data-url-read-max:get'),
    set: maxMb => ipcRenderer.invoke('synapse:data-url-read-max:set', maxMb)
  },
  readFileText: (filePath, options) => ipcRenderer.invoke('synapse:readFileText', filePath, options),
  readPluginSource: (filePath: string) => ipcRenderer.invoke('synapse:readPluginSource', filePath),
  selectPaths: options => ipcRenderer.invoke('synapse:selectPaths', options),
  selectSavePath: options => ipcRenderer.invoke('synapse:selectSavePath', options),
  saveTextFileAs: request => ipcRenderer.invoke('synapse:saveTextFileAs', request),
  writeClipboard: text => ipcRenderer.invoke('synapse:writeClipboard', text),
  readClipboard: () => ipcRenderer.invoke('synapse:readClipboard'),
  saveGatewayFile: payload => ipcRenderer.invoke('synapse:saveGatewayFile', payload),
  saveImageFromUrl: url => ipcRenderer.invoke('synapse:saveImageFromUrl', url),
  contextMenuEdit: command => ipcRenderer.invoke('synapse:context-menu:edit', command),
  contextMenuCopyImage: () => ipcRenderer.invoke('synapse:context-menu:copy-image'),
  contextMenuSpellcheck: action => ipcRenderer.invoke('synapse:context-menu:spellcheck', action),
  contextMenuGuestAddWord: payload => ipcRenderer.invoke('synapse:context-menu:guest-add-word', payload),
  spellcheckDictionary: (op, word) => ipcRenderer.invoke('synapse:spellcheck:dictionary', { op, word }),
  onContextMenuSpellcheck: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:context-menu-spellcheck', listener)

    return () => ipcRenderer.removeListener('synapse:context-menu-spellcheck', listener)
  },
  saveImageBuffer: (data, ext, name) => ipcRenderer.invoke('synapse:saveImageBuffer', { data, ext, name }),
  capturePreview: payload => ipcRenderer.invoke('synapse:capturePreview', payload),
  savePastedText: text => ipcRenderer.invoke('synapse:savePastedText', { text }),
  saveClipboardImage: () => ipcRenderer.invoke('synapse:saveClipboardImage'),
  getPathForFile: file => {
    try {
      return webUtils.getPathForFile(file) || ''
    } catch {
      return ''
    }
  },
  normalizePreviewTarget: (target, baseDir) => ipcRenderer.invoke('synapse:normalizePreviewTarget', target, baseDir),
  watchPreviewFile: url => ipcRenderer.invoke('synapse:watchPreviewFile', url),
  watchDirectory: dir => ipcRenderer.invoke('synapse:watchDirectory', dir),
  stopPreviewFileWatch: id => ipcRenderer.invoke('synapse:stopPreviewFileWatch', id),
  setActiveWork: payload => ipcRenderer.send('synapse:active-work', payload),
  scheduleStreamWorkWake: (token, delayMs) => ipcRenderer.send('synapse:stream-work-wake', { token, delayMs }),
  onStreamWorkWake: callback => {
    const listener = (_event, token) => callback(token)
    ipcRenderer.on('synapse:stream-work-ready', listener)

    return () => ipcRenderer.removeListener('synapse:stream-work-ready', listener)
  },
  setTitleBarTheme: payload => ipcRenderer.send('synapse:titlebar-theme', payload),
  setNativeTheme: mode => ipcRenderer.send('synapse:native-theme', mode),
  setTranslucency: payload => ipcRenderer.send('synapse:translucency', payload),
  setKeepAwake: mode => ipcRenderer.send('synapse:keep-awake', mode),
  // Once per computer, after a timed sleep interrupted a turn with keep-awake off.
  onKeepAwakeOffer: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:keep-awake-offer', listener)

    return () => ipcRenderer.removeListener('synapse:keep-awake-offer', listener)
  },
  minimizeToTray: {
    get: () => ipcRenderer.invoke('synapse:minimize-to-tray:get'),
    set: on => ipcRenderer.invoke('synapse:minimize-to-tray:set', on),
    onChanged: callback => {
      const listener = (_event, status) => callback(status)
      ipcRenderer.on('synapse:minimize-to-tray:changed', listener)

      return () => ipcRenderer.removeListener('synapse:minimize-to-tray:changed', listener)
    }
  },
  gatewayService: {
    get: () => ipcRenderer.invoke('synapse:gateway-service:get'),
    set: enabled => ipcRenderer.invoke('synapse:gateway-service:set', enabled),
    onChanged: callback => {
      const listener = (_event: unknown, status: GatewayServiceStatus) => callback(status)
      ipcRenderer.on('synapse:gateway-service:changed', listener)

      return () => ipcRenderer.removeListener('synapse:gateway-service:changed', listener)
    }
  } satisfies GatewayServiceBridge,
  setDisableF12: blocked => ipcRenderer.send('synapse:devtools:disable-f12', blocked),
  setF12ShortcutActive: active => ipcRenderer.send('synapse:f12ShortcutActive', Boolean(active)),
  onF12Shortcut: callback => {
    const listener = (_event, input) => callback(input)
    ipcRenderer.on('synapse:f12-shortcut', listener)

    return () => ipcRenderer.removeListener('synapse:f12-shortcut', listener)
  },
  setArchiveUndoShortcutActive: active => ipcRenderer.send('synapse:archiveUndoShortcutActive', Boolean(active)),
  onUndoShortcut: callback => {
    const listener = (_event: Electron.IpcRendererEvent, source?: 'menu') => callback(source)
    ipcRenderer.on('synapse:undo-shortcut', listener)

    return () => ipcRenderer.removeListener('synapse:undo-shortcut', listener)
  },
  setPreviewShortcutActive: active => ipcRenderer.send('synapse:previewShortcutActive', Boolean(active)),
  setPreviewGuestHidden: (webContentsId, hidden) =>
    ipcRenderer.send('synapse:preview-guest-hidden', { webContentsId, hidden: Boolean(hidden) }),
  beginPreviewGuestActivity: webContentsId => ipcRenderer.invoke('synapse:preview-guest-activity:begin', webContentsId),
  endPreviewGuestActivity: token => ipcRenderer.invoke('synapse:preview-guest-activity:end', token),
  executePreviewGuestScript: (token, code) => ipcRenderer.invoke('synapse:preview-guest-activity:script', token, code),
  syncPreviewSignins: request => ipcRenderer.invoke('synapse:preview-signins:sync', request),
  migratePreviewSigninsForProfile: (request: { oldProfile: string; newProfile: string }) =>
    ipcRenderer.invoke('synapse:preview-signins:profile-renamed', request),
  dropPreviewSigninsForProfile: (request: { profile: string }) =>
    ipcRenderer.invoke('synapse:preview-signins:profile-deleted', request),
  openExternal: url => ipcRenderer.invoke('synapse:openExternal', url),
  freeTierChallenge: {
    // Load the account service's challenge page in a hidden window (revealed
    // only if the page asks for the human). Resolves with how it ended.
    run: request => ipcRenderer.invoke('synapse:freeTierChallenge:run', request)
  },
  mcpOauth: {
    // One-shot loopback listener for MCP OAuth against remote backends: bind
    // on this machine, hand redirectUri to mcp.servers.oauth.start, then wait
    // for the provider redirect and relay code/state via oauth.callback.
    listen: () => ipcRenderer.invoke('synapse:mcp-oauth:listen'),
    wait: (id, timeoutMs) => ipcRenderer.invoke('synapse:mcp-oauth:wait', id, timeoutMs),
    cancel: id => ipcRenderer.invoke('synapse:mcp-oauth:cancel', id)
  },
  openPreviewInBrowser: url => ipcRenderer.invoke('synapse:openPreviewInBrowser', url),
  reachPreviewUrl: url => ipcRenderer.invoke('synapse:preview:reach', url),
  setActiveConnectionRoute: route => ipcRenderer.send('synapse:connection:active-route', route),
  fetchLinkTitle: url => ipcRenderer.invoke('synapse:fetchLinkTitle', url),
  resolveFavicon: url => ipcRenderer.invoke('synapse:resolveFavicon', url),
  sanitizeWorkspaceCwd: cwd => ipcRenderer.invoke('synapse:workspace:sanitize', cwd),
  settings: {
    getDefaultProjectDir: () => ipcRenderer.invoke('synapse:setting:defaultProjectDir:get'),
    setDefaultProjectDir: dir => ipcRenderer.invoke('synapse:setting:defaultProjectDir:set', dir),
    pickDefaultProjectDir: () => ipcRenderer.invoke('synapse:setting:defaultProjectDir:pick')
  },
  preparedSubmissions: {
    read: () => ipcRenderer.invoke('synapse:prepared-submissions:read'),
    update: (key, entry) => ipcRenderer.invoke('synapse:prepared-submissions:update', key, entry),
    compareAndSet: (key, expected, entry) =>
      ipcRenderer.invoke('synapse:prepared-submissions:compare-and-set', key, expected, entry)
  },
  zoom: {
    // Current zoom of this window, as { level, percent }.
    get: () => ipcRenderer.invoke('synapse:zoom:get'),
    // Synchronous zoom factor (1 = 100%). Coordinate math needs it in the
    // same tick as the event it converts, so no IPC round-trip here.
    factor: () => webFrame.getZoomFactor(),
    setPercent: percent => ipcRenderer.send('synapse:zoom:set-percent', percent),
    // Fires on every zoom change, including the Ctrl/Cmd +/-/0 shortcuts,
    // so the settings UI can stay in sync with the keyboard.
    onChanged: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:zoom:changed', listener)

      return () => ipcRenderer.removeListener('synapse:zoom:changed', listener)
    }
  },
  revealLogs: () => ipcRenderer.invoke('synapse:logs:reveal'),
  takeCrashRecoveryNotices: () => ipcRenderer.invoke('synapse:crash-notice:take'),
  getRecentLogs: () => ipcRenderer.invoke('synapse:logs:recent'),
  // Fire-and-forget: persists a renderer error-boundary catch (with component
  // stack) to desktop.log so crashes survive the window (#79428).
  reportRendererError: report => ipcRenderer.send('synapse:logs:renderer-error', report),
  logLine: (line: string): void => ipcRenderer.send('synapse:logs:renderer-line', line),
  readDir: dirPath => ipcRenderer.invoke('synapse:fs:readDir', dirPath),
  gitRoot: startPath => ipcRenderer.invoke('synapse:fs:gitRoot', startPath),
  revealPath: targetPath => ipcRenderer.invoke('synapse:fs:reveal', targetPath),
  openDir: dirPath => ipcRenderer.invoke('synapse:fs:openDir', dirPath),
  desktopPluginsRoot: () => ipcRenderer.invoke('synapse:fs:desktopPluginsRoot'),
  reconcileDesktopPlugins: async () => (await ipcRenderer.invoke('synapse:fs:reconcileDesktopPlugins')).published,
  reconcileDesktopPluginsReport: () => ipcRenderer.invoke('synapse:fs:reconcileDesktopPlugins'),
  adoptDesktopHalf: payload => ipcRenderer.invoke('synapse:fs:adoptDesktopHalf', payload),
  logsRoot: (profile?: string) => ipcRenderer.invoke('synapse:fs:logsRoot', profile),
  renamePath: (targetPath, newName) => ipcRenderer.invoke('synapse:fs:rename', targetPath, newName),
  writeTextFile: (filePath, content) => ipcRenderer.invoke('synapse:fs:writeText', filePath, content),
  trashPath: targetPath => ipcRenderer.invoke('synapse:fs:trash', targetPath),
  pluginFiles: {
    request: (pluginId, labels) => ipcRenderer.invoke('synapse:pluginFiles:request', pluginId, labels),
    grants: pluginId => ipcRenderer.invoke('synapse:pluginFiles:grants', pluginId),
    revoke: (pluginId, folderId) => ipcRenderer.invoke('synapse:pluginFiles:revoke', pluginId, folderId),
    op: (pluginId, request) => ipcRenderer.invoke('synapse:pluginFiles:op', pluginId, request),
    onChanged: callback => {
      const listener = (_event, change) => callback(change)
      ipcRenderer.on('synapse:pluginFiles:changed', listener)

      return () => ipcRenderer.removeListener('synapse:pluginFiles:changed', listener)
    }
  },
  git: {
    worktreeList: repoPath => ipcRenderer.invoke('synapse:git:worktreeList', repoPath),
    worktreeAdd: (repoPath, options) => ipcRenderer.invoke('synapse:git:worktreeAdd', repoPath, options),
    worktreeRemove: (repoPath, worktreePath, options) =>
      ipcRenderer.invoke('synapse:git:worktreeRemove', repoPath, worktreePath, options),
    branchSwitch: (repoPath, branch) => ipcRenderer.invoke('synapse:git:branchSwitch', repoPath, branch),
    branchList: repoPath => ipcRenderer.invoke('synapse:git:branchList', repoPath),
    baseBranchList: repoPath => ipcRenderer.invoke('synapse:git:baseBranchList', repoPath),
    repoStatus: repoPath => ipcRenderer.invoke('synapse:git:repoStatus', repoPath),
    fileDiff: (repoPath, filePath) => ipcRenderer.invoke('synapse:git:fileDiff', repoPath, filePath),
    scanRepos: (roots, options) => ipcRenderer.invoke('synapse:git:scanRepos', roots, options),
    review: {
      list: (repoPath, scope, baseRef) => ipcRenderer.invoke('synapse:git:review:list', repoPath, scope, baseRef),
      diff: (repoPath, filePath, scope, baseRef, staged) =>
        ipcRenderer.invoke('synapse:git:review:diff', repoPath, filePath, scope, baseRef, staged),
      stage: (repoPath, filePath) => ipcRenderer.invoke('synapse:git:review:stage', repoPath, filePath),
      unstage: (repoPath, filePath) => ipcRenderer.invoke('synapse:git:review:unstage', repoPath, filePath),
      revert: (repoPath, filePath) => ipcRenderer.invoke('synapse:git:review:revert', repoPath, filePath),
      revParse: (repoPath, ref) => ipcRenderer.invoke('synapse:git:review:revParse', repoPath, ref),
      commit: (repoPath, message, push) => ipcRenderer.invoke('synapse:git:review:commit', repoPath, message, push),
      commitContext: repoPath => ipcRenderer.invoke('synapse:git:review:commitContext', repoPath),
      push: repoPath => ipcRenderer.invoke('synapse:git:review:push', repoPath),
      shipInfo: repoPath => ipcRenderer.invoke('synapse:git:review:shipInfo', repoPath),
      prList: (repoPath, branches, numbers) =>
        ipcRenderer.invoke('synapse:git:review:prList', repoPath, branches, numbers),
      createPr: repoPath => ipcRenderer.invoke('synapse:git:review:createPr', repoPath)
    }
  },
  terminal: {
    attach: id => ipcRenderer.invoke('synapse:terminal:attach', id),
    cwd: id => ipcRenderer.invoke('synapse:terminal:cwd', id),
    dispose: id => ipcRenderer.invoke('synapse:terminal:dispose', id),
    resize: (id, size) => ipcRenderer.invoke('synapse:terminal:resize', id, size),
    start: options => ipcRenderer.invoke('synapse:terminal:start', options),
    write: (id, data) => ipcRenderer.invoke('synapse:terminal:write', id, data),
    onData: (id, callback) => {
      const channel = `synapse:terminal:${id}:data`
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on(channel, listener)

      return () => ipcRenderer.removeListener(channel, listener)
    },
    onExit: (id, callback) => {
      const channel = `synapse:terminal:${id}:exit`
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on(channel, listener)

      return () => ipcRenderer.removeListener(channel, listener)
    }
  },
  userDevice: {
    state: () => ipcRenderer.invoke('synapse:user-device:state'),
    setMode: (agent, mode) => ipcRenderer.invoke('synapse:user-device:set-mode', agent, mode),
    forgetAgent: (agent, renamedTo) => ipcRenderer.invoke('synapse:user-device:forget-agent', agent, renamedTo),
    authorize: (params, agent, consented) =>
      ipcRenderer.invoke('synapse:user-device:authorize', params, agent, consented === true),
    exec: (params, agent) => ipcRenderer.invoke('synapse:user-device:exec', params, agent),
    cancel: (params, agent) => ipcRenderer.invoke('synapse:user-device:cancel', params, agent),
    release: (params, agent) => ipcRenderer.invoke('synapse:user-device:release', params, agent),
    onChanged: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:user-device:changed', listener)

      return () => ipcRenderer.removeListener('synapse:user-device:changed', listener)
    }
  },
  onClosePreviewRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:close-preview-requested', listener)

    return () => ipcRenderer.removeListener('synapse:close-preview-requested', listener)
  },
  onPreviewNav: callback => {
    const listener = (_event, command, requestId?: unknown) => {
      const claimed = callback(command) === true

      if (typeof requestId === 'number') {
        ipcRenderer.send('synapse:preview-nav-result', requestId, claimed)
      }
    }

    ipcRenderer.on('synapse:preview-nav', listener)

    return () => ipcRenderer.removeListener('synapse:preview-nav', listener)
  },
  onOpenFolderRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:open-folder-requested', listener)

    return () => ipcRenderer.removeListener('synapse:open-folder-requested', listener)
  },
  onOpenUpdatesRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:open-updates', listener)

    return () => ipcRenderer.removeListener('synapse:open-updates', listener)
  },
  onDeepLink: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:deep-link', listener)

    return () => ipcRenderer.removeListener('synapse:deep-link', listener)
  },
  signalDeepLinkReady: () => ipcRenderer.invoke('synapse:deep-link-ready'),
  // A pop-out's Sign in to Nous: the main window runs it (electron/cloud-signin-window.ts).
  requestCloudSignIn: () => ipcRenderer.send('synapse:cloud-signin:request'),
  takeCloudSignInRequest: () => ipcRenderer.invoke('synapse:cloud-signin:take'),
  onCloudSignInRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:cloud-signin:start', listener)

    return () => ipcRenderer.removeListener('synapse:cloud-signin:start', listener)
  },
  // The main window's sign-in succeeded: every window hears it (a parked Cloud machine redials).
  cloudSignInDone: () => ipcRenderer.send('synapse:cloud-signin:done'),
  onCloudSignedIn: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:cloud-signin:signed-in', listener)

    return () => ipcRenderer.removeListener('synapse:cloud-signin:signed-in', listener)
  },
  probePluginRepo: payload => ipcRenderer.invoke('synapse:plugin:probe', payload),
  installDesktopPlugin: payload => ipcRenderer.invoke('synapse:plugin:installDesktop', payload),
  removeDesktopPlugin: payload => ipcRenderer.invoke('synapse:plugin:removeDesktop', payload),
  onWindowStateChanged: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:window-state-changed', listener)

    return () => ipcRenderer.removeListener('synapse:window-state-changed', listener)
  },
  onFocusSession: callback => {
    const listener = (_event, sessionId) => callback(sessionId)
    ipcRenderer.on('synapse:focus-session', listener)

    return () => ipcRenderer.removeListener('synapse:focus-session', listener)
  },
  onNotificationAction: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:notification-action', listener)

    return () => ipcRenderer.removeListener('synapse:notification-action', listener)
  },
  onNotificationActivate: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:notification-activate', listener)

    return () => ipcRenderer.removeListener('synapse:notification-activate', listener)
  },
  onExternalOpenFailed: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:external-open-failed', listener)

    return () => ipcRenderer.removeListener('synapse:external-open-failed', listener)
  },
  onPreviewFileChanged: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:preview-file-changed', listener)

    return () => ipcRenderer.removeListener('synapse:preview-file-changed', listener)
  },
  onBackendExit: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:backend-exit', listener)

    return () => ipcRenderer.removeListener('synapse:backend-exit', listener)
  },
  // Soft gateway-mode apply finished tearing down the primary backend. Renderer
  // should wipe session lists + re-dial without a window reload. `detail.profile`
  // names the one profile whose route moved (a plugin's setProfileBackend).
  onConnectionApplied: callback => {
    const listener = (_event, detail) => callback(detail && typeof detail === 'object' ? detail : {})
    ipcRenderer.on('synapse:connection:applied', listener)

    return () => ipcRenderer.removeListener('synapse:connection:applied', listener)
  },
  onPowerResume: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:power-resume', listener)

    return () => ipcRenderer.removeListener('synapse:power-resume', listener)
  },
  // AC ↔ battery transitions; renderers slow their backstop polls on battery.
  getOnBattery: () => ipcRenderer.invoke('synapse:power-battery:get'),
  onBatteryChanged: callback => {
    const listener = (_event, onBattery) => callback(Boolean(onBattery))
    ipcRenderer.on('synapse:power-battery', listener)

    return () => ipcRenderer.removeListener('synapse:power-battery', listener)
  },
  // Whether the user is at this computer, by the OS idle clock where one is trustworthy.
  presence: {
    get: () => ipcRenderer.invoke('synapse:presence:get'),
    onChange: callback => {
      const listener = (_event, snapshot) => callback(snapshot)
      ipcRenderer.on('synapse:presence', listener)

      return () => ipcRenderer.removeListener('synapse:presence', listener)
    }
  },
  onBootProgress: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:boot-progress', listener)

    return () => ipcRenderer.removeListener('synapse:boot-progress', listener)
  },
  // First-launch bootstrap progress -- emitted by the install.ps1 stage
  // runner in main.ts (apps/desktop/electron/bootstrap-runner.ts).
  // Renderer's install overlay subscribes to live events and queries the
  // current snapshot via getBootstrapState() to recover after a devtools
  // reload mid-bootstrap.
  getBootstrapState: () => ipcRenderer.invoke('synapse:bootstrap:get'),
  probeLocalBackend: () => ipcRenderer.invoke('synapse:local-backend:probe'),
  continueBootstrapLocal: () => ipcRenderer.invoke('synapse:bootstrap:continue-local'),
  recycleBackend: profile => ipcRenderer.invoke('synapse:backend:recycle', profile),
  resetBootstrap: () => ipcRenderer.invoke('synapse:bootstrap:reset'),
  updateHold: {
    recheck: () => ipcRenderer.invoke('synapse:update-hold:recheck'),
    quit: () => ipcRenderer.invoke('synapse:update-hold:quit'),
    startAnyway: (request: { holdId: string; confirmed: true }) =>
      ipcRenderer.invoke('synapse:update-hold:start-anyway', request)
  },
  repairBootstrap: () => ipcRenderer.invoke('synapse:bootstrap:repair'),
  cancelBootstrap: () => ipcRenderer.invoke('synapse:bootstrap:cancel'),
  onBootstrapEvent: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('synapse:bootstrap:event', listener)

    return () => ipcRenderer.removeListener('synapse:bootstrap:event', listener)
  },
  getVersion: (scope?: { connectionId?: string; profile?: string }) => ipcRenderer.invoke('synapse:version', scope),
  relaunchApp: () => ipcRenderer.invoke('synapse:app:relaunch'),
  getMachineProfile: () => ipcRenderer.invoke('synapse:machine:profile'),
  getRemoteDisplayReason: () => ipcRenderer.invoke('synapse:get-remote-display-reason'),
  uninstall: {
    summary: () => ipcRenderer.invoke('synapse:uninstall:summary'),
    run: mode => ipcRenderer.invoke('synapse:uninstall:run', { mode }),
    openAppsSettings: () => ipcRenderer.invoke('synapse:uninstall:openAppsSettings')
  },
  updates: {
    check: opts => ipcRenderer.invoke('synapse:updates:check', opts),
    apply: opts => ipcRenderer.invoke('synapse:updates:apply', opts),
    setChannel: name => ipcRenderer.invoke('synapse:updates:channel:set', name),
    getPrestage: () => ipcRenderer.invoke('synapse:updates:prestage:get'),
    setPrestage: enabled => ipcRenderer.invoke('synapse:updates:prestage:set', enabled),
    onStatus: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:updates:status', listener)

      return () => ipcRenderer.removeListener('synapse:updates:status', listener)
    },
    onProgress: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('synapse:updates:progress', listener)

      return () => ipcRenderer.removeListener('synapse:updates:progress', listener)
    },
    takePendingRun: () => ipcRenderer.invoke('synapse:updates:metric:take'),
    ackPendingRun: sent => ipcRenderer.invoke('synapse:updates:metric:ack', sent),
    onPendingRun: callback => {
      const listener = () => callback()
      ipcRenderer.on('synapse:updates:metric:pending', listener)

      return () => ipcRenderer.removeListener('synapse:updates:metric:pending', listener)
    }
  },
  desktopMetrics: {
    setEnabled: (on, profile) => ipcRenderer.invoke('synapse:desktop-metrics:set-enabled', on, profile),
    takeRendererCrashes: () => ipcRenderer.invoke('synapse:desktop-metrics:crash:take'),
    ackRendererCrashes: sent => ipcRenderer.invoke('synapse:desktop-metrics:crash:ack', sent)
  },
  themes: {
    fetchMarketplace: id => ipcRenderer.invoke('synapse:vscode-theme:fetch', id),
    searchMarketplace: query => ipcRenderer.invoke('synapse:vscode-theme:search', query)
  },
  // Find-in-page (Ctrl/Cmd+F): delegates to Electron's
  // webContents.findInPage on the IPC sender's window so a Cmd+F pressed
  // in a secondary session window searches THAT window, not the primary.
  // `onFoundInPage` returns the unsubscribe fn; the renderer wires it via
  // `initFindInPageListener` in store/find-in-page.ts and tears it down
  // when the FindBar unmounts.
  findInPage: (query, options) => ipcRenderer.invoke('synapse:find-in-page', query, options),
  stopFindInPage: () => ipcRenderer.invoke('synapse:stop-find-in-page'),
  onFoundInPage: callback => {
    const listener = (_event, result) => callback(result)
    ipcRenderer.on('synapse:found-in-page', listener)

    return () => ipcRenderer.removeListener('synapse:found-in-page', listener)
  },
  // Main-process `before-input-event` forwards Ctrl/Cmd+F here so renderer
  // can open the FindBar even when the GTK compositor has already grabbed
  // the chord at the windowing layer (#81727).
  onOpenFindBarRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('synapse:open-find-bar', listener)

    return () => ipcRenderer.removeListener('synapse:open-find-bar', listener)
  }
})
