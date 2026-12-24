import { decompressSync, strFromU8 } from '../libs/fflate.min.js';
import { DATA_URL, METADATA_URL } from './config.js';

export async function fetchDataset(cacheMode) {
    const response = await fetch(DATA_URL, { cache: cacheMode });
    if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
    const compressedBuffer = await response.arrayBuffer();
    const decompressed = decompressSync(new Uint8Array(compressedBuffer));
    return JSON.parse(strFromU8(decompressed));
}

export async function fetchMetadata(cacheMode) {
    try {
        const response = await fetch(METADATA_URL, { cache: cacheMode });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } catch (error) {
        console.warn('No se pudo obtener metadata de actualización', error);
        return null;
    }
}

export async function loadAllData(cacheMode = 'default') {
    const [dataset, metadata] = await Promise.all([
        fetchDataset(cacheMode),
        fetchMetadata(cacheMode),
    ]);
    return { dataset, metadata };
}
