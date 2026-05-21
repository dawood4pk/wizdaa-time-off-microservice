const { stableJson } = require('../../src/common/stable-json');

describe('stableJson', () => {
  test('keeps object hashes stable regardless of key order', () => {
    expect(stableJson({ b: 2, a: 1 })).toBe(stableJson({ a: 1, b: 2 }));
  });

  test('handles arrays and nested objects', () => {
    expect(stableJson([{ z: true, a: false }])).toBe('[{"a":false,"z":true}]');
  });
});
