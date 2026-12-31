/**
 * Zero-dependency browser .xlsx reader using ZIP central/local headers,
 * DecompressionStream('deflate-raw'), and DOMParser for sharedStrings + sheet1.
 */

const readUint16LE = (view, offset) => view.getUint16(offset, true);
const readUint32LE = (view, offset) => view.getUint32(offset, true);

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Browser does not support .xlsx decompression. Please upload a .csv file.");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new TextDecoder("utf-8").decode(buf);
}

async function extractZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const entries = new Map();

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (readUint32LE(view, i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("Invalid .xlsx archive.");

  const cdCount = readUint16LE(view, eocdOffset + 10);
  let cdOffset = readUint32LE(view, eocdOffset + 16);

  for (let idx = 0; idx < cdCount; idx++) {
    if (readUint32LE(view, cdOffset) !== 0x02014b50) break;
    const method = readUint16LE(view, cdOffset + 10);
    const compSize = readUint32LE(view, cdOffset + 20);
    const nameLen = readUint16LE(view, cdOffset + 28);
    const extraLen = readUint16LE(view, cdOffset + 30);
    const commentLen = readUint16LE(view, cdOffset + 32);
    const localOffset = readUint32LE(view, cdOffset + 42);

    const name = new TextDecoder("utf-8").decode(
      bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen)
    );

    if (readUint32LE(view, localOffset) === 0x04034b50) {
      const localNameLen = readUint16LE(view, localOffset + 26);
      const localExtraLen = readUint16LE(view, localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const slice = bytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) {
        entries.set(name, new TextDecoder("utf-8").decode(slice));
      } else if (method === 8) {
        entries.set(name, await inflateRaw(slice));
      }
    }

    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const colLettersToIndex = (ref) => {
  const letters = (ref.match(/^[A-Z]+/) || ["A"])[0];
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
};

export async function parseXlsxFile(file) {
  const buf = await file.arrayBuffer();
  const entries = await extractZipEntries(buf);

  const parser = new DOMParser();
  const sharedStrings = [];
  if (entries.has("xl/sharedStrings.xml")) {
    const ssDoc = parser.parseFromString(entries.get("xl/sharedStrings.xml"), "application/xml");
    ssDoc.querySelectorAll("si").forEach((si) => {
      const parts = Array.from(si.querySelectorAll("t")).map((t) => t.textContent || "");
      sharedStrings.push(parts.join(""));
    });
  }

  const sheetXml =
    entries.get("xl/worksheets/sheet1.xml") ||
    Array.from(entries.entries()).find(([k]) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))?.[1];
  if (!sheetXml) {
    throw new Error("No worksheet found inside .xlsx file.");
  }

  const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
  const matrix = [];
  sheetDoc.querySelectorAll("sheetData > row").forEach((rowEl) => {
    const rowArr = [];
    rowEl.querySelectorAll("c").forEach((cellEl) => {
      const ref = cellEl.getAttribute("r") || "A1";
      const colIdx = colLettersToIndex(ref);
      const cellType = cellEl.getAttribute("t");
      let val = "";
      if (cellType === "inlineStr") {
        val = cellEl.querySelector("is t")?.textContent || "";
      } else {
        const rawV = cellEl.querySelector("v")?.textContent ?? "";
        if (cellType === "s") {
          val = sharedStrings[Number(rawV)] ?? "";
        } else {
          val = rawV;
        }
      }
      rowArr[colIdx] = String(val).trim();
    });
    if (rowArr.some((v) => v !== undefined && v !== "")) {
      matrix.push(rowArr);
    }
  });

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h) => String(h || "").trim()).filter(Boolean);
  const rows = matrix.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = r[i] ?? "";
    });
    return obj;
  });
  return { headers, rows };
}
