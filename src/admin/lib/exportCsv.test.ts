import {csvCell} from './exportCsv';
test('CSV escapes formula injection and quotes',()=>{expect(csvCell('=1+1')).toBe('"\'=1+1"');expect(csvCell('  @SUM(A1)')).toBe('"\'  @SUM(A1)"');expect(csvCell('Bob "shop"')).toBe('"Bob ""shop"""');expect(csvCell(325)).toBe('"325"');});
