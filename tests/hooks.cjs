// Minimal hook runner for state transitions in hooks without a DOM dependency.
// The production hook runs unchanged; only React scheduling is synchronous here.
function hookRunner() {
  const state = [];
  const refs = [];
  let cursor = 0;
  let refCursor = 0;
  const effects = [];
  const react = {
    ...require('react'),
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useRef(initial) { const index = refCursor++; return refs[index] ??= { current: initial }; },
    useCallback: fn => fn,
    useEffect: fn => effects.push(fn),
    createContext: () => ({ Provider: 'provider' }),
  };
  return { react, state, effects, render(fn) { cursor = 0; refCursor = 0; return fn(); } };
}
module.exports = { hookRunner };
