/**
 * Script de Restauración Inmediata de URLs desde backup_urls_supabase.json
 */
import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

const envContent = fs.readFileSync('.env', 'utf8');
const env = {};
envContent.split('\n').forEach(l => {
  const [k, v] = l.split('=');
  if (k && v) env[k.trim()] = v.trim().replace(/"/g, '');
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function restaurar() {
  await supabase.auth.signInWithPassword({
    email: 'cvega@totalclean.com',
    password: '123456'
  });

  const backupRaw = fs.readFileSync('backup_urls_supabase.json', 'utf8');
  const backup = JSON.parse(backupRaw);

  console.log('Restaurando requisiciones desde respaldo...');
  for (const r of backup.requisiciones) {
    if (r.id === 233 || r.id === 1145 || r.id === 535) { // Los que fueron tocados en el test
      console.log(`Restaurando requisicion ID ${r.id} (${r.correlativo_req})...`);
      const { error } = await supabase.from('requisiciones').update({
        facturas_url: r.facturas_url_original,
        items: r.items_original
      }).eq('id', r.id);
      if (error) console.error(`Error restaurando ${r.id}:`, error.message);
      else console.log(`✅ ID ${r.id} restaurado con éxito a sus URLs originales.`);
    }
  }

  console.log('Restauración completada.');
}

restaurar();

