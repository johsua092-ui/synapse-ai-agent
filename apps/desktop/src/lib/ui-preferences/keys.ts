/**
 * Which persisted keys are machine-level UI preferences (#145213).
 *
 * Only these leave localStorage for the machine's shared store, so native
 * Desktop and every browser that opens this machine's Webapp show the same
 * choices. Scoped families keep their scope inside the key name (a
 * `….profile.<name>` or per-connection suffix): only the location changes.
 *
 * Deliberately NOT here (they stay in this browser/window):
 * - credentials, grants and connection config: gateway registry, custom model
 *   endpoints, plugin decisions and preview-script grants, embed permissions;
 * - per-window or per-device runtime state: layout tree, open tiles and tabs,
 *   last route/session, scroll, zoom, pet and popout geometry, keep-awake;
 * - drafts, queues, journals and caches: composer queue, in-flight turns,
 *   pending/prepared submissions, previews, pricing, backend skin cache, the
 *   "provider configured" onboarding cache (each backend answers that itself);
 * - one-off notices: butterbar, update and real-profile prompts.
 */

const SHARED_KEYS: ReadonlySet<string> = new Set([
  // Appearance.
  'synapse-desktop-theme-v2',
  'synapse-desktop-mode-v1',
  'synapse-desktop-profile-themes-v1',
  'synapse-desktop-profile-modes-v1',
  'synapse-desktop-user-themes-v1',
  'synapse.desktop.backdrop.v1',
  'synapse.desktop.chat-text-scale.v1',
  'synapse.desktop.edgeHoverReveal.v1',
  'synapse.desktop.interfaceMode.v1',
  'synapse.desktop.portalAccent.v1',
  'synapse.desktop.portalArtwork.v1',
  'synapse.desktop.portalDensity.v1',
  'synapse.desktop.portalReadingWidth.v1',
  'synapse.desktop.portalSidebarStyle.v1',
  'synapse.desktop.textDirection',
  'synapse.desktop.translucency.v2',
  'synapse.desktop.user-bubble-transparency.v1',
  // Sessions sidebar and profile rail.
  'synapse.desktop.agentShell.v1',
  'synapse.desktop.agentsGroupedByWorkspace',
  'synapse.desktop.profileColors',
  'synapse.desktop.profileOrder',
  'synapse.desktop.profileRailVisible',
  'synapse.desktop.sessionListDensity',
  'synapse.desktop.sessionOrder',
  'synapse.desktop.sessionOrder.manual',
  'synapse.desktop.showAllProfiles',
  'synapse.desktop.sidebarAgentsGrouped.allProfiles',
  'synapse.desktop.sidebarCardRows',
  'synapse.desktop.sidebarGrouping',
  'synapse.desktop.sidebarGrouping.allProfiles',
  'synapse.desktop.sidebarHideMessaging',
  'synapse.desktop.sidebarRowMeta',
  'synapse.desktop.sidebarShowAllSessions',
  'synapse.desktop.sidebarShowArchived',
  'synapse.desktop.sidebarSortKey',
  // Status bar.
  'synapse.desktop.statusbarHidden.v2',
  'synapse.desktop.statusbarOrder.v1',
  'synapse.desktop.statusbarVisible.v2',
  // Transcript and tools.
  'synapse.desktop.hideThreadTimeline',
  'synapse.desktop.reasoning.collapsedByDefault',
  'synapse.desktop.toolView.hideCodeDiffs',
  'synapse.desktop.toolView.technical',
  // Shell, panes and behaviour.
  'synapse.desktop.alwaysExternalLinks.v1',
  'synapse.desktop.capabilities.catalogCardView',
  'synapse.desktop.composerAutopredict.v1',
  'synapse.desktop.composerPopout.enabled',
  'synapse.desktop.composerPopout.gesturesEnabled',
  'synapse.desktop.files.showIgnored',
  'synapse.desktop.keybinds',
  'synapse.desktop.layoutPresets.v2',
  'synapse.desktop.panesFlipped',
  'synapse.desktop.tabStripDefault',
  'synapse.desktop.titlebarAppActions',
  // Guidance: what the user already skipped, saw or dismissed does not come
  // back in every new browser or origin (#145600).
  'synapse-onboarding-skipped-v1',
  'synapse.desktop.guidance.v1',
  'synapse.desktop.tips.last.v1',
  'synapse.desktop.tips.next.v1',
  'synapse.desktop.tips.retired.v1',
  'synapse.desktop.tips.rotation.v1',
  'synapse.desktop.tips.shownAt.v1',
  'synapse.desktop.tours.v1',
  // Sound and media.
  'synapse.desktop.autoSpeakReplies',
  'synapse.desktop.completionSoundVariantId',
  'synapse.desktop.completionSoundVolume',
  'synapse.desktop.hapticsMuted',
  'synapse.desktop.videoPlaybackSpeed',
  // Model picker.
  'synapse.desktop.collapsed-providers',
  'synapse.desktop.favorite-models',
  // visible-models is a diff against known-models: they only make sense together.
  'synapse.desktop.known-models',
  'synapse.desktop.model-presets',
  'synapse.desktop.visible-models'
])

/** Families whose scope rides in the key suffix (gateway aliases/order/collapsed). */
const SHARED_PREFIXES: readonly string[] = ['synapse.desktop.sidebar.gatewayGroups.v1.']

export function isSharedPreferenceKey(key: string): boolean {
  return SHARED_KEYS.has(key) || SHARED_PREFIXES.some(prefix => key.startsWith(prefix))
}
