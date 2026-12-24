import test from 'node:test';
import assert from 'node:assert/strict';
import { buildADIF } from '../modules/logbook.js';
import { gridToLatLng } from '../modules/stations.js';
import { latLngToGrid } from '../modules/map.js';
import { escapeHtml } from '../modules/escape.js';

const qso = {
    callsign: 'LU2EUE', qsoDate: '20260101', timeOn: '120000', timeOff: '120100',
    band: '40m', mode: 'SSB', rstSent: '59', rstRecv: '59',
};

test('ADIF: encabezado válido y largos correctos', () => {
    const adif = buildADIF([{ ...qso, notes: 'Bahía Blanca, año nuevo' }]);
    assert.notEqual(adif[0], '<');
    assert.match(adif, /<PROGRAMID:10>BuscadorSD\n/);
    assert.match(adif, /<NOTES:23>Bahia Blanca, ano nuevo </);
    for (const [, len, value] of adif.matchAll(/<\w+:(\d+)>([^<\n]*)/g)) {
        assert.equal(value.trimEnd().length, Number(len));
    }
});

test('ADIF: submodos', () => {
    assert.match(buildADIF([{ ...qso, mode: 'FT4' }]), /<MODE:4>MFSK <SUBMODE:3>FT4/);
    assert.match(buildADIF([{ ...qso, mode: 'FT8' }]), /<MODE:3>FT8 <RST/);
});

test('grid: ida y vuelta, e inválidos', () => {
    const [lat, lng] = gridToLatLng(latLngToGrid(-34.6, -58.4));
    assert.ok(Math.abs(lat + 34.6) < 0.05 && Math.abs(lng + 58.4) < 0.1);
    for (const invalid of ['', 'GF', 'ZZZZ', 'GF05t', '1234']) assert.equal(gridToLatLng(invalid), null);
});

test('escapeHtml', () => {
    assert.equal(escapeHtml('<img src="x">'), '&lt;img src=&quot;x&quot;&gt;');
    assert.equal(escapeHtml(undefined), '');
});
