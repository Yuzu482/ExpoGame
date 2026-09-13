import assert from 'node:assert/strict';
import { createVisibilityHandler } from '../src/platform/appLifecycle';
import { setAppActive, useAppLifecycleStore } from '../src/store/appLifecycleStore';

const events: boolean[] = [];
const handler = createVisibilityHandler('active', value => { events.push(value); setAppActive(value); });
handler.change('inactive'); handler.change('background'); handler.focus();
assert.deepEqual(events, [true, false]);
handler.change('active'); handler.blur(); handler.change('active');
assert.deepEqual(events, [true, false, true, false], 'Duplicate active does not override Android blur');
handler.focus(); handler.focus();
assert.deepEqual(events, [true, false, true, false, true]);
assert.equal(useAppLifecycleStore.getState().resumeId, 2);
assert.equal(setAppActive(true), false);
const startup: boolean[] = [];
createVisibilityHandler('background', value => startup.push(value));
assert.deepEqual(startup, [false]);
console.log('App lifecycle passed: inactive/background deduplication, Android focus ordering, initial background and resume generations.');
