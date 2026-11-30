const fs = require('fs');
const acorn = require('acorn');

const rutaIndex = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\index.html';
const rutaJson = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\temas_extraidos.json';

const html = fs.readFileSync(rutaIndex, 'utf8');

const bloquesScript = [];
const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
let match;
while ((match = scriptRegex.exec(html)) !== null) {
    bloquesScript.push(match[1]);
}

const requeridas = ['T', 'TOTAL', 'TXT', 'CONTACTOS', 'X', 'M', 'NOGIF', 'INICIO', 'FIN'];

let scriptContent = null;
for (const bloque of bloquesScript) {
    const tieneTodas = requeridas.every(v => new RegExp('var\\s+' + v + '\\s*=').test(bloque));
    if (tieneTodas) { scriptContent = bloque; break; }
}

if (!scriptContent) {
    throw new Error('No se encontró un bloque <script> con todas las variables requeridas. Se buscaban: ' + requeridas.join(', '));
}

const ast = acorn.parse(scriptContent, { ecmaVersion: 2020 });

const declaraciones = {};
for (const node of ast.body) {
    if (node.type === 'VariableDeclaration') {
        for (const d of node.declarations) {
            if (d.id.type === 'Identifier') {
                declaraciones[d.id.name] = d.init;
            }
        }
    }
}

const PROPIEDADES_PROHIBIDAS = ['__proto__', 'prototype', 'constructor'];
const METODOS_PERMITIDOS = ['map', 'join'];

function evaluar(node, entorno) {
    if (!node) throw new Error('Nodo nulo');

    switch (node.type) {
        case 'Literal': return node.value;
        case 'Identifier':
            if (!(node.name in entorno)) throw new Error('Identificador no definido: ' + node.name);
            return entorno[node.name];
        case 'ArrayExpression': return node.elements.map(e => evaluar(e, entorno));
        case 'ObjectExpression': {
            const obj = Object.create(null);
            for (const prop of node.properties) {
                if (prop.type !== 'Property') throw new Error('Propiedad no soportada: ' + prop.type);
                let key;
                if (prop.key.type === 'Identifier') key = prop.key.name;
                else if (prop.key.type === 'Literal') key = String(prop.key.value);
                else throw new Error('Tipo de clave no soportado: ' + prop.key.type);
                if (PROPIEDADES_PROHIBIDAS.includes(key)) throw new Error('Clave prohibida en objeto: ' + key);
                obj[key] = evaluar(prop.value, entorno);
            }
            return obj;
        }
        case 'BinaryExpression': {
            const izq = evaluar(node.left, entorno);
            const der = evaluar(node.right, entorno);
            if (node.operator === '+') return izq + der;
            throw new Error('Operador binario no soportado: ' + node.operator);
        }
        case 'MemberExpression': {
            const obj = evaluar(node.object, entorno);
            const prop = node.computed ? evaluar(node.property, entorno) : node.property.name;
            if (PROPIEDADES_PROHIBIDAS.includes(String(prop))) throw new Error('Propiedad prohibida: ' + prop);
            if (obj === null || obj === undefined) throw new Error('Intento de acceder a propiedad "' + prop + '" de ' + obj);
            if (typeof obj[prop] === 'undefined' && !METODOS_PERMITIDOS.includes(String(prop))) {
                throw new Error('Propiedad no encontrada: ' + prop);
            }
            return obj[prop];
        }
        case 'CallExpression': {
            if (node.callee.type !== 'MemberExpression') throw new Error('Llamada no permitida: ' + node.callee.type);
            const metodo = node.callee.property.name;
            if (!METODOS_PERMITIDOS.includes(metodo)) throw new Error('Método no permitido: ' + metodo);
            const obj = evaluar(node.callee.object, entorno);
            if (!Array.isArray(obj)) throw new Error('Se intentó llamar .' + metodo + '() sobre un no-array');
            if (metodo === 'map') {
                const fnNode = node.arguments[0];
                if (!fnNode) throw new Error('Falta el argumento de .map()');
                if (fnNode.type !== 'FunctionExpression' && fnNode.type !== 'ArrowFunctionExpression') {
                    throw new Error('Argumento de .map() no soportado: ' + fnNode.type);
                }
                return obj.map(crearFuncion(fnNode, entorno));
            }
            if (metodo === 'join') {
                const sep = node.arguments[0] ? evaluar(node.arguments[0], entorno) : ',';
                return obj.join(sep);
            }
        }
        case 'FunctionExpression':
        case 'ArrowFunctionExpression':
            return { __fn: node };
        default:
            throw new Error('Tipo de nodo no soportado: ' + node.type);
    }
}

function crearFuncion(fnNode, entorno) {
    return function(...args) {
        const nuevoEntorno = Object.create(entorno);
        if (fnNode.params) {
            fnNode.params.forEach((p, i) => {
                if (p.type === 'Identifier') nuevoEntorno[p.name] = args[i];
                else throw new Error('Parámetro no soportado: ' + p.type);
            });
        }
        if (fnNode.body.type === 'BlockStatement') {
            for (const stmt of fnNode.body.body) {
                if (stmt.type === 'ReturnStatement') return evaluar(stmt.argument, nuevoEntorno);
                if (stmt.type === 'VariableDeclaration') {
                    for (const d of stmt.declarations) {
                        if (d.id.type === 'Identifier') nuevoEntorno[d.id.name] = evaluar(d.init, nuevoEntorno);
                        else throw new Error('Declaración local no soportada: ' + d.id.type);
                    }
                } else throw new Error('Sentencia no soportada en cuerpo de función: ' + stmt.type);
            }
            throw new Error('Función sin return');
        }
        return evaluar(fnNode.body, nuevoEntorno);
    };
}

const entorno = { Array, String, Object, JSON };
const orden = ['CONTACTOS', 'T', 'TOTAL', 'TXT', 'M', 'NOGIF', 'INICIO', 'FIN', 'X'];
const faltantes = orden.filter(n => !declaraciones[n]);
if (faltantes.length > 0) throw new Error('Variables no encontradas: ' + faltantes.join(', '));

for (const nombre of orden) {
    try { entorno[nombre] = evaluar(declaraciones[nombre], entorno); }
    catch (e) { throw new Error('Error al evaluar ' + nombre + ': ' + e.message); }
}

const { T, TOTAL, TXT, M, X, NOGIF, INICIO, FIN, CONTACTOS } = entorno;

if (TOTAL !== 49) throw new Error('TOTAL es ' + TOTAL + ', se esperaba 49');
if (!Array.isArray(T)) throw new Error('T no es un array');
if (T.length !== 49) throw new Error('T tiene ' + T.length + ' títulos, se esperaban 49');
for (let i = 0; i < T.length; i++) {
    if (typeof T[i] !== 'string') throw new Error('T[' + i + '] no es un string');
    if (T[i].trim() === '') throw new Error('T[' + i + '] está vacío');
}

function esObjetoPlano(v, nombre) {
    if (v === null || v === undefined) throw new Error(nombre + ' es ' + v);
    if (Array.isArray(v)) throw new Error(nombre + ' es un array, se esperaba un objeto');
    if (typeof v !== 'object') throw new Error(nombre + ' es ' + typeof v + ', se esperaba un objeto');
}
esObjetoPlano(TXT, 'TXT');
esObjetoPlano(M, 'M');
esObjetoPlano(X, 'X');
esObjetoPlano(NOGIF, 'NOGIF');

if (typeof CONTACTOS !== 'string') throw new Error('CONTACTOS no es un string');
if (typeof FIN !== 'string') throw new Error('FIN no es un string');
if (!Array.isArray(INICIO)) throw new Error('INICIO no es un array');
if (X[26] !== CONTACTOS) throw new Error('X[26] no coincide con CONTACTOS');

function validarClaves(obj, nombre) {
    for (const key of Object.keys(obj)) {
        if (!/^\d+$/.test(key)) throw new Error(nombre + ' tiene una clave no numérica: "' + key + '"');
        const num = Number(key);
        if (num < 1 || num > 49) throw new Error(nombre + ' tiene una clave fuera de rango: "' + key + '" (' + num + ')');
    }
}
validarClaves(TXT, 'TXT');
validarClaves(M, 'M');
validarClaves(X, 'X');
validarClaves(NOGIF, 'NOGIF');

const tiposPermitidos = ['i:', 'a:', 'v:', 's:', 'd:', 'n:'];
let totalRefs = 0;
for (const key of Object.keys(M)) {
    if (!Array.isArray(M[key])) throw new Error('M[' + key + '] no es un array');
    for (const el of M[key]) {
        if (typeof el !== 'string') throw new Error('M[' + key + '] contiene un elemento no-string');
        if (!tiposPermitidos.some(t => el.startsWith(t))) {
            throw new Error('M[' + key + '] contiene un elemento con formato inválido: "' + el + '"');
        }
        totalRefs++;
    }
}

console.log('=== VALIDACIONES ===');
console.log('TOTAL:', TOTAL, '(OK)');
console.log('T:', T.length, 'títulos no vacíos (OK)');
console.log('TXT:', Object.keys(TXT).length, 'entradas (objeto válido)');
console.log('M:', Object.keys(M).length, 'temas con multimedia (objeto válido)');
console.log('Referencias multimedia totales:', totalRefs);
console.log('NOGIF:', JSON.stringify(NOGIF), '(objeto válido)');
console.log('X[26] === CONTACTOS:', X[26] === CONTACTOS ? 'SÍ' : 'NO');
console.log('INICIO:', INICIO.length, 'elementos');
console.log('FIN:', FIN.length, 'caracteres');

const temas = [];
for (let i = 1; i <= 49; i++) {
    if (T[i-1] === undefined) throw new Error('Falta título para tema ' + i);
    const tieneTexto = Object.prototype.hasOwnProperty.call(TXT, i);
    const tieneMultimedia = Object.prototype.hasOwnProperty.call(M, i);
    const tieneHtml = Object.prototype.hasOwnProperty.call(X, i);

    temas.push({
        numero: i,
        titulo: T[i-1],
        texto: tieneTexto ? TXT[i] : null,
        multimedia: tieneMultimedia ? M[i] : null,
        html_especial: tieneHtml ? X[i] : null
    });
}

const resultado = {
    total: TOTAL,
    nogif: NOGIF,
    inicio: INICIO,
    fin: FIN,
    temas: temas
};

fs.writeFileSync(rutaJson, JSON.stringify(resultado, null, 2), 'utf8');
console.log('');
console.log('JSON generado en:', rutaJson);
console.log('Temas incluidos:', temas.length);
