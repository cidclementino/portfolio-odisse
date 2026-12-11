// Uma vez só: leva a foto do estúdio (Sobre) que ainda estava no repositório
// (images/equipe/odisse-arquitetos-002.jpg) para a nuvem, nos três tamanhos que o
// painel usa (2400, 1200 e 960 px, em WebP), e troca a referência na página Sobre.
// Se a foto do Sobre já estiver na nuvem (tem "ref"), não faz nada.
// Uso: API=https://... SITE_SENHA=... node scripts/migrar-foto-sobre.mjs
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

const API = (process.env.API || 'https://site-odisse.reservaprojectbasework.workers.dev').replace(/\/$/, '');
const SENHA = process.env.SITE_SENHA;
if (!SENHA) throw new Error('Falta SITE_SENHA');
const auth = { Authorization: `Bearer ${SENHA}` };
const ARQUIVO = 'images/equipe/odisse-arquitetos-002.jpg';

const r = await fetch(`${API}/api/admin/paginas/sobre`, { headers: auth });
if (!r.ok) throw new Error(`Sobre: HTTP ${r.status}`);
const sobre = await r.json();
if (sobre.foto?.ref) { console.log(`A foto do Sobre já está na nuvem (${sobre.foto.ref}). Nada a fazer.`); process.exit(0); }
if (sobre.foto?.src !== `/${ARQUIVO}`) throw new Error(`Foto do Sobre inesperada: ${JSON.stringify(sobre.foto)}`);

const original = await readFile(ARQUIVO);
const ref = randomUUID().replace(/-/g, '').slice(0, 16);
let tam = null;
for (const [sufixo, lado] of [['', 2400], ['-m', 1200], ['-s', 960]]) {
  const { data, info } = await sharp(original).rotate()
    .resize(lado, lado, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  if (!tam) tam = { w: info.width, h: info.height };
  const put = await fetch(`${API}/api/admin/imagens/${ref}${sufixo}`, {
    method: 'PUT', headers: { ...auth, 'Content-Type': 'image/webp' }, body: data,
  });
  if (!put.ok) throw new Error(`${ref}${sufixo}: envio falhou (HTTP ${put.status})`);
  console.log(`  ${ref}${sufixo}: ${info.width}×${info.height}, ${Math.round(data.length / 1024)} KB`);
}

sobre.foto = { ref, ...tam };
const gravar = await fetch(`${API}/api/admin/paginas/sobre`, {
  method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify(sobre),
});
if (!gravar.ok) throw new Error(`Sobre: gravação falhou (HTTP ${gravar.status})`);
console.log(`Pronto: foto do Sobre agora é ${ref} (${tam.w}×${tam.h}).`);
