#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// Usage: node minify.js [input] [output]
const inputPath = process.argv[2] || path.join('build', 'analytics-free.js');
const outputPath = process.argv[3] || path.join('build', 'analytics-free.min.js');

console.log('📦 Minifying bundle...');
console.log('   Input :', inputPath);
console.log('   Output:', outputPath);

try {
  const code = fs.readFileSync(inputPath, 'utf8');
  
  // Basic minification (remove comments, extra whitespace, etc.)
  const minified = code
    .replace(/\/\*[\s\S]*?\*\//g, '') // Remove multi-line comments
    .replace(/(^|\s)\/\/.*$/gm, '$1') // Remove single-line comments
    .replace(/\s+/g, ' ') // Collapse multiple spaces to single space
    .replace(/\s*([{}();,=])\s*/g, '$1') // Remove spaces around operators
    .replace(/\s*([{}();,=])\s*/g, '$1') // Do it again for nested cases
    .trim();
  
  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  fs.writeFileSync(outputPath, minified);
  
  console.log('Original size:', (code.length / 1024).toFixed(2), 'KB');
  console.log('Minified size:', (minified.length / 1024).toFixed(2), 'KB');
  console.log('Size reduction:', ((code.length - minified.length) / code.length * 100).toFixed(1) + '%');
  
  console.log('✅ Minification completed:', outputPath);
} catch (error) {
  console.error('❌ Minification failed:', error.message);
  process.exit(1);
}
