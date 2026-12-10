// Gera config.js a partir das variáveis de ambiente da Vercel.
// Não usa nenhuma chave no código: os valores vêm do painel da Vercel.
const fs = require('fs');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
if (!url || !key) {
  console.warn('AVISO: NEXT_PUBLIC_SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_ANON_KEY não definidas. O painel vai mostrar a tela de ligação ao Supabase.');
}
const out = 'window.__SUPABASE_URL = ' + JSON.stringify(url) + ';\n' +
  'window.__SUPABASE_ANON_KEY = ' + JSON.stringify(key) + ';\n';
fs.writeFileSync('config.js', out);
console.log('config.js gerado (URL presente: ' + Boolean(url) + ', chave presente: ' + Boolean(key) + ').');
