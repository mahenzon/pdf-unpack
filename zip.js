// ZIP32, method 0 (store). Reuse the File objects as Blob parts instead of
// allocating another full-size byte array or recompressing embedded files.
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

function checkCancelled(signal) {
  if (signal.aborted) throw signal.reason ?? new DOMException('ZIP creation cancelled', 'AbortError');
}

async function checksum(file, signal) {
  let crc = 0xffffffff;
  const chunkSize = 512 * 1024;
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    checkCancelled(signal);
    const bytes = new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer());
    for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
  }
  return ~crc >>> 0;
}

export async function makeZip(files, signal) {
  const parts = [], directory = [];
  let offset = 0, directorySize = 0;
  const encoder = new TextEncoder();
  if (files.length >= 0xffff) throw new RangeError('Too many files for ZIP32');
  for (const file of files) {
    const name = encoder.encode(file.name);
    if (name.length > 0xffff || offset + file.size + 30 + name.length >= 0xffffffff) {
      throw new RangeError('File exceeds ZIP32 limits');
    }

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // Version needed to extract
    local.setUint16(6, 0x0800, true); // UTF-8 filenames
    const date = new Date(file.lastModified);
    local.setUint16(10, date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1, true);
    local.setUint16(12, (date.getFullYear() - 1980) << 9 | (date.getMonth() + 1) << 5 | date.getDate(), true);
    local.setUint32(14, await checksum(file, signal), true);
    local.setUint32(18, file.size, true);
    local.setUint32(22, file.size, true);
    local.setUint16(26, name.length, true);
    parts.push(local, name, file);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer).set(new Uint8Array(local.buffer, 4), 6);
    entry.setUint32(42, offset, true);
    directory.push(entry, name);
    offset += local.byteLength + name.length + file.size;
    directorySize += entry.byteLength + name.length;
  }

  checkCancelled(signal);
  if (offset + directorySize + 22 >= 0xffffffff) throw new RangeError('Archive exceeds ZIP32 limits');
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: 'application/zip' });
}
