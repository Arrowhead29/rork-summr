import { betCodeText, code128 } from '@/utils/code128';

// The same bars a reference Code 128 encoder draws for this text.
const SUMMR_1A2B3C4D = '110100100001101110100011011101110101110110001011101100011000101110100110111001001110011010100011000110011100101000101100011001011100100010001101100100111010110001000101011110001100011101011';

test('a bet code is real Code 128, start to stop with its check symbol', () => {
  const widths = code128('SUMMR-1A2B3C4D');
  const bits = widths.map((w, i) => (i % 2 ? '0' : '1').repeat(w)).join('');
  expect(bits).toBe(SUMMR_1A2B3C4D);
});

test('a bet always gets the same code, from the end of its id', () => {
  expect(betCodeText('m3x9k2-abc123def')).toBe('SUMMR-ABC123DEF'.slice(0, 6) + 'ABC123DEF'.slice(-8));
  expect(betCodeText('abc')).toBe('SUMMR-ABC');
});
