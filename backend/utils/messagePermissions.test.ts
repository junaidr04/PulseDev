import assert from 'node:assert/strict';
import test from 'node:test';
import { canManageMessage } from './messagePermissions.js';

test('message owners can manage their own non-bot messages', () => {
  assert.equal(canManageMessage({ userId: 'user-1' }, 'user-1'), true);
});

test("users cannot manage another user's or an assistant's message", () => {
  assert.equal(canManageMessage({ userId: 'user-2' }, 'user-1'), false);
  assert.equal(
    canManageMessage({ userId: 'user-1', isAiResponse: true }, 'user-1'),
    false
  );
  assert.equal(canManageMessage({ userId: 'user-1', userRole: 'bot' }, 'user-1'), false);
});
