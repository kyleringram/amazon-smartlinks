const LEVEL_L = {
  formatBits: 1,
  blocks: {
    1: [{ count: 1, data: 19, ecc: 7 }],
    2: [{ count: 1, data: 34, ecc: 10 }],
    3: [{ count: 1, data: 55, ecc: 15 }],
    4: [{ count: 1, data: 80, ecc: 20 }],
    5: [{ count: 1, data: 108, ecc: 26 }],
    6: [{ count: 2, data: 68, ecc: 18 }],
    7: [{ count: 2, data: 78, ecc: 20 }],
    8: [{ count: 2, data: 97, ecc: 24 }],
    9: [{ count: 2, data: 116, ecc: 30 }],
    10: [
      { count: 2, data: 68, ecc: 18 },
      { count: 2, data: 69, ecc: 18 }
    ]
  }
};

const ALIGNMENT_POSITIONS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50]
};

const BYTE_CAPACITY = {
  1: 17,
  2: 32,
  3: 53,
  4: 78,
  5: 106,
  6: 134,
  7: 154,
  8: 192,
  9: 230,
  10: 271
};

const PAD_BYTES = [0xec, 0x11];
const MASK_PATTERN = 0;

export function makeQrSvg(value, options = {}) {
  const modules = makeQrModules(value);
  const scale = options.scale || 4;
  const quiet = options.quiet ?? 4;
  const size = modules.length + quiet * 2;
  const rects = [];

  for (let y = 0; y < modules.length; y += 1) {
    for (let x = 0; x < modules.length; x += 1) {
      if (modules[y][x]) {
        rects.push(`<rect x="${x + quiet}" y="${y + quiet}" width="1" height="1"/>`);
      }
    }
  }

  return `<svg class="qr-code" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * scale}" height="${size * scale}" role="img" aria-label="QR code for smart link"><rect width="100%" height="100%" fill="#fff"/><g fill="#18212a">${rects.join('')}</g></svg>`;
}

export function makeQrModules(value) {
  const bytes = Array.from(new TextEncoder().encode(String(value)));
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;
  const modules = makeMatrix(size, false);
  const reserved = makeMatrix(size, false);
  const codewords = makeCodewords(bytes, version);

  drawFunctionPatterns(modules, reserved, version);
  drawFormatBits(modules, reserved, LEVEL_L.formatBits, MASK_PATTERN);

  if (version >= 7) {
    drawVersionBits(modules, reserved, version);
  }

  drawCodewords(modules, reserved, codewords);

  return modules;
}

function chooseVersion(byteLength) {
  for (const [version, capacity] of Object.entries(BYTE_CAPACITY)) {
    if (byteLength <= capacity) {
      return Number(version);
    }
  }

  throw new Error('This smart link is too long to fit in the built-in QR code. Use the copy button instead.');
}

function makeCodewords(bytes, version) {
  const blocks = expandBlocks(LEVEL_L.blocks[version]);
  const dataCodewords = blocks.reduce((total, block) => total + block.data, 0);
  const bitCapacity = dataCodewords * 8;
  const bits = [];

  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, version <= 9 ? 8 : 16);

  for (const byte of bytes) {
    appendBits(bits, byte, 8);
  }

  appendBits(bits, 0, Math.min(4, bitCapacity - bits.length));

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const data = [];
  for (let index = 0; index < bits.length; index += 8) {
    data.push(bitsToByte(bits.slice(index, index + 8)));
  }

  for (let index = 0; data.length < dataCodewords; index += 1) {
    data.push(PAD_BYTES[index % PAD_BYTES.length]);
  }

  const splitData = [];
  let offset = 0;
  for (const block of blocks) {
    const blockData = data.slice(offset, offset + block.data);
    splitData.push({
      data: blockData,
      ecc: reedSolomonRemainder(blockData, block.ecc)
    });
    offset += block.data;
  }

  return interleaveBlocks(splitData);
}

function expandBlocks(groups) {
  return groups.flatMap((group) => (
    Array.from({ length: group.count }, () => ({ data: group.data, ecc: group.ecc }))
  ));
}

function appendBits(bits, value, length) {
  if (bits.length + length < bits.length) {
    throw new Error('Invalid bit length.');
  }

  for (let index = length - 1; index >= 0; index -= 1) {
    bits.push((value >>> index) & 1);
  }
}

function bitsToByte(bits) {
  return bits.reduce((byte, bit) => (byte << 1) | bit, 0);
}

function interleaveBlocks(blocks) {
  const codewords = [];
  const maxData = Math.max(...blocks.map((block) => block.data.length));
  const maxEcc = Math.max(...blocks.map((block) => block.ecc.length));

  for (let index = 0; index < maxData; index += 1) {
    for (const block of blocks) {
      if (index < block.data.length) {
        codewords.push(block.data[index]);
      }
    }
  }

  for (let index = 0; index < maxEcc; index += 1) {
    for (const block of blocks) {
      if (index < block.ecc.length) {
        codewords.push(block.ecc[index]);
      }
    }
  }

  return codewords;
}

function drawFunctionPatterns(modules, reserved, version) {
  const size = modules.length;

  drawFinder(modules, reserved, 3, 3);
  drawFinder(modules, reserved, size - 4, 3);
  drawFinder(modules, reserved, 3, size - 4);
  drawTimingPatterns(modules, reserved);
  drawAlignmentPatterns(modules, reserved, version);
  setFunctionModule(modules, reserved, 8, size - 8, true);
}

function drawFinder(modules, reserved, centerX, centerY) {
  for (let y = -4; y <= 4; y += 1) {
    for (let x = -4; x <= 4; x += 1) {
      const xx = centerX + x;
      const yy = centerY + y;

      if (!isInMatrix(modules, xx, yy)) {
        continue;
      }

      const distance = Math.max(Math.abs(x), Math.abs(y));
      setFunctionModule(modules, reserved, xx, yy, distance !== 2 && distance !== 4);
    }
  }
}

function drawTimingPatterns(modules, reserved) {
  const size = modules.length;

  for (let index = 8; index < size - 8; index += 1) {
    setFunctionModule(modules, reserved, 6, index, index % 2 === 0);
    setFunctionModule(modules, reserved, index, 6, index % 2 === 0);
  }
}

function drawAlignmentPatterns(modules, reserved, version) {
  const positions = ALIGNMENT_POSITIONS[version];
  const size = modules.length;

  for (const x of positions) {
    for (const y of positions) {
      const overlapsFinder = (x < 9 && y < 9) || (x > size - 10 && y < 9) || (x < 9 && y > size - 10);

      if (!overlapsFinder) {
        drawAlignment(modules, reserved, x, y);
      }
    }
  }
}

function drawAlignment(modules, reserved, centerX, centerY) {
  for (let y = -2; y <= 2; y += 1) {
    for (let x = -2; x <= 2; x += 1) {
      const distance = Math.max(Math.abs(x), Math.abs(y));
      setFunctionModule(modules, reserved, centerX + x, centerY + y, distance !== 1);
    }
  }
}

function drawCodewords(modules, reserved, codewords) {
  const size = modules.length;
  const bits = codewords.flatMap((codeword) => (
    Array.from({ length: 8 }, (_, index) => (codeword >>> (7 - index)) & 1)
  ));
  let bitIndex = 0;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right -= 1;
    }

    for (let row = 0; row < size; row += 1) {
      const y = upward ? size - 1 - row : row;

      for (let column = 0; column < 2; column += 1) {
        const x = right - column;

        if (reserved[y][x]) {
          continue;
        }

        const bit = bitIndex < bits.length ? bits[bitIndex] : 0;
        modules[y][x] = Boolean(bit) !== maskBit(MASK_PATTERN, x, y);
        bitIndex += 1;
      }
    }

    upward = !upward;
  }
}

function drawFormatBits(modules, reserved, errorCorrectionLevel, mask) {
  const size = modules.length;
  const bits = getFormatBits((errorCorrectionLevel << 3) | mask);

  for (let index = 0; index <= 5; index += 1) {
    setFunctionModule(modules, reserved, 8, index, getBit(bits, index));
  }

  setFunctionModule(modules, reserved, 8, 7, getBit(bits, 6));
  setFunctionModule(modules, reserved, 8, 8, getBit(bits, 7));
  setFunctionModule(modules, reserved, 7, 8, getBit(bits, 8));

  for (let index = 9; index < 15; index += 1) {
    setFunctionModule(modules, reserved, 14 - index, 8, getBit(bits, index));
  }

  for (let index = 0; index < 8; index += 1) {
    setFunctionModule(modules, reserved, size - 1 - index, 8, getBit(bits, index));
  }

  for (let index = 8; index < 15; index += 1) {
    setFunctionModule(modules, reserved, 8, size - 15 + index, getBit(bits, index));
  }

  setFunctionModule(modules, reserved, 8, size - 8, true);
}

function drawVersionBits(modules, reserved, version) {
  const size = modules.length;
  const bits = getVersionBits(version);

  for (let index = 0; index < 18; index += 1) {
    const bit = getBit(bits, index);
    const a = size - 11 + (index % 3);
    const b = Math.floor(index / 3);

    setFunctionModule(modules, reserved, a, b, bit);
    setFunctionModule(modules, reserved, b, a, bit);
  }
}

function setFunctionModule(modules, reserved, x, y, value) {
  modules[y][x] = Boolean(value);
  reserved[y][x] = true;
}

function makeMatrix(size, value) {
  return Array.from({ length: size }, () => Array(size).fill(value));
}

function isInMatrix(modules, x, y) {
  return y >= 0 && y < modules.length && x >= 0 && x < modules.length;
}

function maskBit(mask, x, y) {
  if (mask !== 0) {
    throw new Error('Unsupported QR mask pattern.');
  }

  return (x + y) % 2 === 0;
}

function getFormatBits(value) {
  let bits = value << 10;

  for (let index = 14; index >= 10; index -= 1) {
    if (((bits >>> index) & 1) !== 0) {
      bits ^= 0x537 << (index - 10);
    }
  }

  return ((value << 10) | bits) ^ 0x5412;
}

function getVersionBits(version) {
  let bits = version << 12;

  for (let index = 17; index >= 12; index -= 1) {
    if (((bits >>> index) & 1) !== 0) {
      bits ^= 0x1f25 << (index - 12);
    }
  }

  return (version << 12) | bits;
}

function getBit(value, index) {
  return ((value >>> index) & 1) !== 0;
}

function reedSolomonRemainder(data, degree) {
  const generator = reedSolomonGenerator(degree);
  const result = Array(degree).fill(0);

  for (const byte of data) {
    const factor = byte ^ result.shift();
    result.push(0);

    for (let index = 0; index < degree; index += 1) {
      result[index] ^= gfMultiply(generator[index + 1], factor);
    }
  }

  return result;
}

function reedSolomonGenerator(degree) {
  let result = [1];

  for (let index = 0; index < degree; index += 1) {
    const root = gfPow(2, index);
    const next = Array(result.length + 1).fill(0);

    for (let coefficient = 0; coefficient < result.length; coefficient += 1) {
      next[coefficient] ^= result[coefficient];
      next[coefficient + 1] ^= gfMultiply(result[coefficient], root);
    }

    result = next;
  }

  return result;
}

function gfPow(value, power) {
  let result = 1;

  for (let index = 0; index < power; index += 1) {
    result = gfMultiply(result, value);
  }

  return result;
}

function gfMultiply(left, right) {
  let result = 0;
  let a = left;
  let b = right;

  while (b !== 0) {
    if ((b & 1) !== 0) {
      result ^= a;
    }

    a <<= 1;
    if ((a & 0x100) !== 0) {
      a ^= 0x11d;
    }

    b >>>= 1;
  }

  return result;
}
