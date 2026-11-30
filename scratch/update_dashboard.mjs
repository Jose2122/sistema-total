import fs from 'fs';

let content = fs.readFileSync('src/Dashboard.jsx', 'utf8');

const idx = content.lastIndexOf('onClick={cerrarSesion}');
if (idx === -1) {
  console.error("cerrarSesion not found in Dashboard.jsx");
  process.exit(1);
}

const divIdx = content.lastIndexOf('<div', idx);
const before = content.slice(0, divIdx);
const after = content.slice(divIdx);

const insertSnippet = `<div 
                    className="user-dropdown-item"
                    onClick={() => navigate('/movil')}
                    style={{ color: '#0284c7', cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', fontWeight: '600', borderBottom: '1px solid #f1f5f9' }}
                  >
                    <Smartphone size={16} />
                    <span>Ir a SITC Móvil</span>
                  </div>\n\n                  `;

content = before + insertSnippet + after;
fs.writeFileSync('src/Dashboard.jsx', content, 'utf8');
console.log('Successfully updated Dashboard.jsx with Mobile link');
