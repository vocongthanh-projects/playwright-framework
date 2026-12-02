export { ConfigurationError, loadEnvFiles, optionalEnv, requireEnv } from './env.js';

export {
  isMobilePlatform,
  resolveMobilePlatform,
  selectByPlatform,
  type MobilePlatform,
} from './platform.js';

export {
  describeLocator,
  role,
  label,
  text,
  placeholder,
  testId,
  viewType,
  eitherVariant,
  dynamicLocator,
  platformLocator,
  type MobileLocatorTarget,
  type MobileLocatorStrategy,
  type PlatformLocatorCandidates,
} from './locators.js';

export {
  assertValidRatio,
  sameBounds,
  computeSafeBounds,
  containsBounds,
  calculateSwipeDuration,
  planBoundedSwipe,
  swipeWithin,
  type Bounds,
  type SwipeDirection,
  type SwipeAxis,
  type BoundedSwipePlan,
  type PlanSwipeInput,
  type SwipeGestureOptions,
} from './gestures.js';

export {
  scrollIntoBounds,
  parseAndroidImeShown,
  isVirtualKeyboardVisible,
  dismissKeyboard,
  confirmKeyboard,
  normalizeUiText,
  readElementText,
  tapElement,
  fillElement,
  fillSensitiveElement,
  navigateBack,
  performWithDialog,
  type ScrollIntoBoundsOptions,
  type TapOptions,
  type FillOptions,
  type DialogHandlingOptions,
} from './interactions.js';

export { step, MobileUiScope, BaseScreen, BaseMobileComponent } from './base-screen.js';

export {
  BaseApiClient,
  createApiFixture,
  pollUntil,
  redactLogText,
  resolveApiProxy,
  type ApiClientConstructor,
  type ApiFixtureOptions,
  type ApiFixtures,
  type ApiProxy,
  type ApiProxyOption,
  type ApiRequestOptions,
  type PollOptions,
} from './api-and-wait.js';
export { standardReporters, type StandardReportersOptions } from './reporting.js';

export {
  DeviceStateStore,
  MobileAppController,
  applyAppReset,
  wakeDeviceScreenSafely,
  lockDeviceScreenSafely,
  type AppResetPolicy,
  type StoredDeviceState,
  type ControllableDevice,
  type ResetAppOptions,
} from './app-lifecycle.js';

export {
  REDACTED_VALUE,
  isSensitiveViewNode,
  redactViewTree,
  sanitizeArtifactName,
} from './evidence.js';

export {
  MobileFrameworkConfigError,
  normalizeRemoteServerUrl,
  validateMobileConfig,
  defineMobileConfig,
  type MobilePlatformTarget,
  type MobileTimeoutsConfig,
  type MobileConfigOptions,
} from './config.js';

export {
  assertConsumerSourceStandards,
  auditConsumerSourceStandards,
  type ConsumerStandardsOptions,
  type StandardsViolation,
} from './standards-guard.js';

export {
  test,
  expect,
  type MobileScreenConstructor,
  type MobileFrameworkOptions,
  type MobileFrameworkFixtures,
} from './fixtures.js';
