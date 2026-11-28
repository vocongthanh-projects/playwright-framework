import type { ViewNode } from '@mobilewright/protocol';

/**
 * Chuỗi che dữ liệu nhạy cảm dùng chung với `playwright-framework-java` và `framework-appium`.
 */
export const REDACTED_VALUE = '<redacted>';

const SENSITIVE_TYPE_PATTERN = /securetextfield|password/i;
const SENSITIVE_KEY_PATTERN = /^(password|passcode|pin|secret|token|authorization|otp)$/i;
const SENSITIVE_ID_PATTERN = /(?:^|[._\-:/])(password|passcode|secret|token|otp)(?:$|[._\-:/])/i;

function isTruthyFlag(value: unknown): boolean {
  return value === true || (typeof value === 'string' && value.toLowerCase() === 'true');
}

export function isSensitiveViewNode(node: ViewNode): boolean {
  if (SENSITIVE_TYPE_PATTERN.test(node.type ?? '')) {
    return true;
  }
  if (
    (node.identifier && SENSITIVE_ID_PATTERN.test(node.identifier)) ||
    (node.resourceId && SENSITIVE_ID_PATTERN.test(node.resourceId))
  ) {
    return true;
  }
  const raw = node.raw;
  if (raw) {
    if (
      isTruthyFlag(raw.password) ||
      isTruthyFlag(raw.secure) ||
      isTruthyFlag(raw.isPassword) ||
      isTruthyFlag(raw['data-sensitive'])
    ) {
      return true;
    }
  }
  return false;
}

function redactRawAttributes(raw?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!raw) {
    return undefined;
  }
  const copy: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (SENSITIVE_KEY_PATTERN.test(key) && typeof val === 'string' && val.length > 0) {
      copy[key] = REDACTED_VALUE;
    } else if (
      (key === 'text' || key === 'value' || key === 'label') &&
      typeof val === 'string' &&
      val.length > 0
    ) {
      copy[key] = REDACTED_VALUE;
    } else {
      copy[key] = val;
    }
  }
  return copy;
}

/**
 * Tạo bản sao sâu (deep clone) cây `ViewNode[]` với toàn bộ giá trị nhạy cảm (`text`, `value`,
 * `label` trên iOS và các thuộc tính `raw`) được thay bằng `<redacted>`. Tuyệt đối không sửa
 * trực tiếp node đang chạy (tương đương `PageSourceRedactor` bên `framework-appium`).
 */
export function redactViewTree(nodes: readonly ViewNode[]): ViewNode[] {
  return nodes.map((node) => {
    const sensitive = isSensitiveViewNode(node);
    const clonedChildren = node.children ? redactViewTree(node.children) : [];
    const cloned: ViewNode = {
      ...node,
      bounds: { ...node.bounds },
      children: clonedChildren,
    };

    if (sensitive) {
      if (cloned.text !== undefined && cloned.text !== '') {
        cloned.text = REDACTED_VALUE;
      }
      if (cloned.value !== undefined && cloned.value !== '') {
        cloned.value = REDACTED_VALUE;
      }
      if (cloned.label !== undefined && cloned.label !== '') {
        cloned.label = REDACTED_VALUE;
      }
      if (cloned.raw) {
        cloned.raw = redactRawAttributes(cloned.raw);
      }
    } else if (cloned.raw) {
      const copy: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(cloned.raw)) {
        copy[key] =
          SENSITIVE_KEY_PATTERN.test(key) && typeof val === 'string' && val.length > 0
            ? REDACTED_VALUE
            : val;
      }
      cloned.raw = copy;
    }

    return cloned;
  });
}

/**
 * Chuyển dấu tiếng Việt (`Đăng nhập` -> `Dang-nhap`) và loại bỏ ký tự nguy hiểm (chặn path
 * traversal `../`, ký tự điều khiển) để sinh tên file artifact an toàn trên mọi hệ điều hành.
 */
export function sanitizeArtifactName(rawName: string): string {
  const trimmed = rawName?.trim() ?? '';
  const transliterated = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0111/g, 'd')
    .replace(/\u0110/g, 'D');
  const cleaned = transliterated
    .replace(/\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
  return cleaned || 'artifact';
}
