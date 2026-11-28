import type { Bounds, SwipeDirection, ViewNode } from '@mobilewright/protocol';
import type { Locator, Screen } from 'mobilewright';

export type { Bounds, SwipeDirection };
export type SwipeAxis = 'vertical' | 'horizontal';

export interface BoundedSwipePlan {
  direction: SwipeDirection;
  distance: number;
  duration: number;
  startX: number;
  startY: number;
}

export interface PlanSwipeInput {
  container: Bounds;
  margin?: number;
  axis?: SwipeAxis;
  /** Desired scroll progression: `'forward'` reveals content further down/right (`up`/`left` finger swipe). */
  progression?: 'forward' | 'backward';
  /** Known target bounds when already present in hierarchy; computes exact delta instead of step ratio. */
  target?: Bounds;
  /** Swipe displacement calibration factor (default `1`). */
  displacementFactor?: number;
  /** Default step ratio of container length when target bounds are unknown (`0 < stepRatio <= 0.8`). */
  stepRatio?: number;
}

export function assertValidRatio(value: number, label = 'Swipe ratio'): void {
  if (!Number.isFinite(value) || value <= 0 || value > 1) {
    throw new Error(`${label} must be > 0 and <= 1 (received: ${value})`);
  }
}

export function sameBounds(a: Bounds, b: Bounds): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * Thu hẹp vùng cuộn vào trong khoảng `margin` ở 4 cạnh để cử chỉ vuốt không chạm nhầm vào
 * thanh điều hướng hệ thống, header cố định hoặc bottom tab bar.
 */
export function computeSafeBounds(container: Bounds, margin = 16): Bounds {
  if (margin < 0) {
    throw new Error(`Safe-area margin cannot be negative (received: ${margin})`);
  }
  const safeMarginX = Math.min(margin, Math.floor(container.width / 4));
  const safeMarginY = Math.min(margin, Math.floor(container.height / 4));
  return {
    x: container.x + safeMarginX,
    y: container.y + safeMarginY,
    width: Math.max(1, container.width - safeMarginX * 2),
    height: Math.max(1, container.height - safeMarginY * 2),
  };
}

/**
 * Checks whether an element's center and edges lie inside the safe scrollable area.
 */
export function containsBounds(element: Bounds, area: Bounds): boolean {
  if (element.width <= 0 || element.height <= 0) {
    return false;
  }
  return (
    element.x >= area.x &&
    element.y >= area.y &&
    element.x + element.width <= area.x + area.width &&
    element.y + element.height <= area.y + area.height
  );
}

/**
 * Tính thời gian vuốt ổn định tỉ lệ theo quãng đường (tránh vuốt quá ngắn thành long-press hoặc
 * vuốt quá nhanh gây trôi quán tính vượt khỏi phần tử cần tìm).
 */
export function calculateSwipeDuration(distance: number): number {
  return Math.min(900, Math.max(280, Math.round(distance * 1.2)));
}

/**
 * Lập kế hoạch đường vuốt đảm bảo luôn nằm gọn trong `container` trên mọi kích thước màn hình.
 */
export function planBoundedSwipe(input: PlanSwipeInput): BoundedSwipePlan {
  const {
    container,
    margin = 16,
    axis = 'vertical',
    progression = 'forward',
    target,
    displacementFactor = 1,
    stepRatio = 0.4,
  } = input;

  assertValidRatio(stepRatio, 'stepRatio');
  if (!Number.isFinite(displacementFactor) || displacementFactor <= 0) {
    throw new Error(`displacementFactor must be positive (received: ${displacementFactor})`);
  }

  const safe = computeSafeBounds(container, margin);
  const axisLength = axis === 'vertical' ? safe.height : safe.width;
  const maxDistance = Math.max(1, Math.round(axisLength * 0.8));
  const minDistance = Math.min(maxDistance, 24);

  let direction: SwipeDirection;
  let desiredShift: number;

  if (target) {
    if (axis === 'vertical') {
      const targetCenterY = target.y + target.height / 2;
      const safeCenterY = safe.y + safe.height / 2;
      const delta = targetCenterY - safeCenterY;
      direction = delta >= 0 ? 'up' : 'down';
      desiredShift = Math.abs(delta) / displacementFactor;
    } else {
      const targetCenterX = target.x + target.width / 2;
      const safeCenterX = safe.x + safe.width / 2;
      const delta = targetCenterX - safeCenterX;
      direction = delta >= 0 ? 'left' : 'right';
      desiredShift = Math.abs(delta) / displacementFactor;
    }
  } else {
    direction =
      axis === 'vertical'
        ? progression === 'forward'
          ? 'up'
          : 'down'
        : progression === 'forward'
          ? 'left'
          : 'right';
    desiredShift = axisLength * stepRatio;
  }

  const distance = Math.max(minDistance, Math.min(maxDistance, Math.round(desiredShift)));
  const half = Math.floor(distance / 2);
  const centerX = Math.round(safe.x + safe.width / 2);
  const centerY = Math.round(safe.y + safe.height / 2);

  const startX =
    axis === 'vertical' ? centerX : direction === 'left' ? centerX + half : centerX - half;
  const startY =
    axis === 'vertical' ? (direction === 'up' ? centerY + half : centerY - half) : centerY;

  return {
    direction,
    distance,
    duration: calculateSwipeDuration(distance),
    startX,
    startY,
  };
}

export function isBoundsRect(value: Locator | Bounds): value is Bounds {
  return (
    typeof (value as Bounds).width === 'number' &&
    typeof (value as Bounds).height === 'number' &&
    !('boundingBox' in value)
  );
}

export async function resolveBounds(region: Locator | Bounds): Promise<Bounds> {
  return isBoundsRect(region) ? region : region.boundingBox();
}

export function* walkViewTree(nodes: readonly ViewNode[]): Generator<ViewNode> {
  for (const node of nodes) {
    yield node;
    if (node.children?.length) {
      yield* walkViewTree(node.children);
    }
  }
}

export async function inferScreenBounds(screen: Screen): Promise<Bounds> {
  let width = 0;
  let height = 0;
  for (const node of walkViewTree(await screen.viewTree())) {
    if (node.bounds) {
      width = Math.max(width, node.bounds.x + node.bounds.width);
      height = Math.max(height, node.bounds.y + node.bounds.height);
    }
  }
  if (width <= 0 || height <= 0) {
    throw new Error('Unable to infer screen dimensions from an empty view hierarchy');
  }
  return { x: 0, y: 0, width, height };
}

export interface SwipeGestureOptions {
  within?: Locator | Bounds;
  /** Ratio of the region dimension (`0 < ratio <= 0.8`). Default `0.4`. */
  ratio?: number;
}

/**
 * Thực hiện thao tác vuốt theo tỉ lệ an toàn bên trong `within` (hoặc toàn màn hình).
 */
export async function swipeWithin(
  screen: Screen,
  direction: SwipeDirection,
  opts: SwipeGestureOptions = {},
): Promise<void> {
  const ratio = opts.ratio ?? 0.4;
  assertValidRatio(ratio, 'Swipe ratio');
  const clampedRatio = Math.min(ratio, 0.8);
  const box = opts.within ? await resolveBounds(opts.within) : await inferScreenBounds(screen);
  const vertical = direction === 'up' || direction === 'down';
  const axisLength = vertical ? box.height : box.width;
  const distance = Math.max(1, Math.round(axisLength * clampedRatio));
  const half = Math.floor(distance / 2);
  const centerX = Math.round(box.x + box.width / 2);
  const centerY = Math.round(box.y + box.height / 2);
  const startX = vertical ? centerX : direction === 'left' ? centerX + half : centerX - half;
  const startY = vertical ? (direction === 'up' ? centerY + half : centerY - half) : centerY;

  await screen.swipe(direction, {
    distance,
    duration: calculateSwipeDuration(distance),
    startX,
    startY,
  });
}
