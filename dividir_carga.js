const fs = require('fs');
const sql = fs.readFileSync('C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\carga_temas.sql', 'utf8');
const lineas = sql.split('\n');
const inserts = lineas.filter(l => l.startsWith('INSERT INTO public.temas'));
const otras = lineas.filter(l => !l.startsWith('INSERT INTO public.temas'));

// Parte 1: temas 1 al 25 + resto (versiones, configuración, validación, commit)
const parte1 = 'BEGIN;\n' + inserts.slice(0, 25).join('\n') + '\n' + otras.slice(1).join('\n');
// Parte 2: temas 26 al 49 + resto
const parte2 = 'BEGIN;\n' + inserts.slice(25).join('\n') + '\n' + otras.slice(1).join('\n');

fs.writeFileSync('C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\carga_parte1.sql', parte1, 'utf8');
fs.writeFileSync('C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\carga_parte2.sql', parte2, 'utf8');
console.log('Parte 1: ' + parte1.length + ' caracteres.');
console.log('Parte 2: ' + parte2.length + ' caracteres.');
