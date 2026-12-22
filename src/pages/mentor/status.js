export const UNAVAILABLE_MESSAGE = 'Unable to connect; your question is saved.';

export const MENTOR_STATUS = Object.freeze({
  thinking: 'Preparing lesson...',
  preparing: 'Preparing lesson...',
  generating: 'Generating explanation...',
  searching: 'Searching educational diagrams...',
  whiteboard: 'Preparing whiteboard...',
  narrating: 'Starting narration...',
  retrying: 'Temporarily busy, retrying...',
  switching: 'Switching to verified fallback...',
  ready: 'Lesson ready.',
});

const RAW_ERROR_PATTERN =
  /(?:api[_ -]?key|gemini|generativelanguage|google\.rpc|resource_exhausted|quota|rate limit|traceback|exception|syntaxerror|typeerror|status\s*code\s*\d{3}|http\s*\d{3}|\{\s*"error"|<html)/i;

export function resolveStatusLabel(stage) {
  return MENTOR_STATUS[stage] || MENTOR_STATUS.preparing;
}

export function sanitizeErrorMessage(message) {
  if (typeof message !== 'string') return UNAVAILABLE_MESSAGE;
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 220) return UNAVAILABLE_MESSAGE;
  if (RAW_ERROR_PATTERN.test(trimmed)) return UNAVAILABLE_MESSAGE;
  return trimmed;
}

export function createSubmitGuard() {
  let active = false;
  return {
    isActive: () => active,
    tryEnter() {
      if (active) return false;
      active = true;
      return true;
    },
    exit() {
      active = false;
    },
  };
}
