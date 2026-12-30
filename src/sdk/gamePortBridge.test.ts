import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_PROTOCOL,
  createDefaultGamePorts,
  sanitizeMountUrl,
  slugifyPortId,
  validateNewPortInput,
  validatePortBridgeMessage,
} from './gamePortBridge';

test('sanitizeMountUrl accepts safe URLs and rejects unsafe schemes', () => {
  assert.equal(sanitizeMountUrl('').valid, true);
  assert.equal(sanitizeMountUrl('https://games.example.com/crash').valid, true);
  assert.equal(sanitizeMountUrl('http://localhost:5174/index.html').valid, true);
  assert.equal(sanitizeMountUrl('/games/dice/index.html').valid, true);
  assert.equal(sanitizeMountUrl('javascript:alert(1)').valid, false);
  assert.equal(sanitizeMountUrl('//evil.example.com/game').valid, false);
});

test('slugifyPortId produces clean port-prefixed slugs', () => {
  assert.equal(slugifyPortId('Tower Climb!'), 'port-tower-climb');
  assert.equal(slugifyPortId('port-roulette'), 'port-roulette');
  assert.equal(slugifyPortId('   '), '');
});

test('validatePortBridgeMessage validates protocol envelope strictly', () => {
  assert.equal(validatePortBridgeMessage(null), null);
  assert.equal(validatePortBridgeMessage({ protocol: 'WRONG', type: 'PORT_INIT', requestId: '1', portId: 'port-crash' }), null);

  const valid = validatePortBridgeMessage({
    protocol: BRIDGE_PROTOCOL,
    type: 'REQUEST_ROUND',
    requestId: 'req-42',
    portId: 'port-crash',
    payload: { wagerAmount: 5 },
  });
  assert.ok(valid);
  assert.equal(valid?.type, 'REQUEST_ROUND');
  assert.equal(valid?.payload?.wagerAmount, 5);
});

test('validateNewPortInput catches duplicates and invalid fields', () => {
  const existing = createDefaultGamePorts();
  const dup = validateNewPortInput(
    { name: 'Crash Clone', id: 'crash', category: 'originals', adapter: 'iframe-postmessage', mountUrl: '', defaultHouseEdge: 0.01 },
    existing,
  );
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.id);

  const valid = validateNewPortInput(
    { name: 'Tower', id: 'tower', category: 'custom', adapter: 'iframe-postmessage', mountUrl: 'https://example.com/tower', defaultHouseEdge: 0.015 },
    existing,
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.cleanId, 'port-tower');
});
