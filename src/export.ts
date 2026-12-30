import { strToU8, zipSync } from 'fflate';

export type ExportFormat = 'csv' | 'json' | 'excel' | 'xlsx';

function csvField(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) && !/^[+-]?\d+(\.\d+)?$/.test(value)
    ? "'" + value : value;
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

function cellXml(value: string, header: boolean) {
  if (value.length > 32767) throw new RangeError('Excel 셀은 32,767자까지 지원합니다.');
  const text = value.replace(/_x[0-9a-f]{4}_/gi, token => '_x005F_' + token.slice(1))
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
  return '<c' + (header ? ' s="1"' : '') + ' t="inlineStr"><is><t xml:space="preserve">' + text + '</t></is></c>';
}

export function workbook(rows: string[][], merges: string[] = [], headerRows = 0, filter?: string) {
  if (rows.length > 1048576 || rows.some(row => row.length > 16384)) {
    throw new RangeError('Excel의 최대 행 또는 열 개수를 초과했습니다.');
  }
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const sheet = rows.map((row, i) => '<row>' + row.map(value => cellXml(value, i < headerRows)).join('') + '</row>').join('');
  const autoFilter = filter ? '<autoFilter ref="' + filter + '"/>' : '';
  const merged = merges.length
    ? '<mergeCells count="' + merges.length + '">' +
      merges.map(ref => '<mergeCell ref="' + ref + '"/>').join('') + '</mergeCells>'
    : '';
  const files = zipSync({
    '[Content_Types].xml': strToU8(`<Types xmlns="${pkg}/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/>
    </Types>`),
    '_rels/.rels': strToU8(`<Relationships xmlns="${pkg}/relationships">
      <Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>
    </Relationships>`),
    'xl/workbook.xml': strToU8(`<workbook xmlns="${main}" xmlns:r="${rel}">
      <sheets><sheet name="LiteGrid" sheetId="1" r:id="rId1"/></sheets>
    </workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<Relationships xmlns="${pkg}/relationships">
      <Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/>
    </Relationships>`),
    'xl/styles.xml': strToU8(`<styleSheet xmlns="${main}">
      <fonts count="2"><font/><font><b/></font></fonts>
      <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="2">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
        <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
          <alignment horizontal="center" vertical="center"/>
        </xf>
      </cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet xmlns="${main}"><sheetData>${sheet}</sheetData>${autoFilter}${merged}</worksheet>`),
  });
  return new Blob([files.slice()], { type: mime + '.sheet' });
}

export function exportData(rows: string[][], format: ExportFormat): Blob {
  switch (format) {
    case 'json':
      return new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' });
    case 'csv': {
      const csv = rows.map(row => row.map(csvField).join(',')).join('\r\n');
      return new Blob(['\uFEFF', csv, '\r\n'], { type: 'text/csv;charset=utf-8' });
    }
    case 'xlsx':
    case 'excel':
      return workbook(rows);
    default:
      throw new TypeError('지원하지 않는 파일 형식입니다.');
  }
}
