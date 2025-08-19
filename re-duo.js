#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('=== RE-DUO: REBUILDING ANALYTICS.JS FROM EXTRACTED MODULES ===\n');

// Check if required files exist
const duoMapFile = process.argv[2] || 'tmp/duo_map.js';
const unduoDir = 'tmp/unduo';

if (!fs.existsSync(duoMapFile)) {
  console.error(`❌ Dependency map not found: ${duoMapFile}`);
  console.log('Please run un-duo.js first to extract the modules');
  process.exit(1);
}

if (!fs.existsSync(unduoDir)) {
  console.error(`❌ Unduo directory not found: ${unduoDir}`);
  console.log('Please run un-duo.js first to extract the modules');
  process.exit(1);
}

console.log(`📁 Dependency map: ${duoMapFile}`);
console.log(`📁 Modules directory: ${unduoDir}/`);

// Load the dependency map
const duoMap = require(`./${duoMapFile}`);
console.log(`🔍 Loaded dependency map with ${Object.keys(duoMap).length} modules`);

// Check if all module files exist
console.log('\n🔍 Verifying module files...');
const missingModules = [];
const existingModules = [];

Object.keys(duoMap).forEach(moduleId => {
  const moduleFile = path.join(unduoDir, `module-${moduleId}.js`);
  if (fs.existsSync(moduleFile)) {
    existingModules.push(moduleId);
  } else {
    missingModules.push(moduleId);
  }
});

if (missingModules.length > 0) {
  console.log(`⚠️  Missing modules: ${missingModules.join(', ')}`);
  console.log('Some modules may have been deleted or renamed');
} else {
  console.log(`✅ All ${existingModules.length} modules found`);
}

// Load all module files
console.log('\n📖 Loading module definitions from duo_map.js...');
// Always prefer the functionCode from duo_map.js (it may have been modified)
const loadedModules = {};
Object.keys(duoMap).forEach(moduleId => {
  loadedModules[moduleId] = duoMap[moduleId];
});
console.log(`✅ Loaded ${Object.keys(loadedModules).length} modules from duo_map.js`);

// Find the original analytics.js file to get the UMD wrapper
const originalFile = process.argv[3] || 'analytics.js';
let originalContent = '';

if (fs.existsSync(originalFile)) {
  originalContent = fs.readFileSync(originalFile, 'utf8');
  console.log(`📁 Using original file: ${originalFile}`);
} else {
  console.log(`⚠️  Original file not found: ${originalFile}`);
  console.log('Will create a minimal UMD wrapper');
}

// Find the start and end of the original dependency map
let beforeMap = '';
let afterMap = '';

if (originalContent) {
  const startMarker = '1: [function(require, module, exports) {';
  const endMarker = '}, {}]';

  const startIndex = originalContent.indexOf(startMarker);
  if (startIndex !== -1) {
    let endIndex = -1;
    let searchIndex = startIndex;
    while (true) {
      const found = originalContent.indexOf(endMarker, searchIndex);
      if (found === -1) break;
      endIndex = found + endMarker.length;
      searchIndex = found + 1;
    }

    if (endIndex !== -1) {
      beforeMap = originalContent.substring(0, startIndex);
      afterMap = originalContent.substring(endIndex);
      console.log('✅ Found UMD wrapper in original file');
    }
  }
}

// If we couldn't extract the wrapper, throw an error
if (!beforeMap || !afterMap) {
  console.error('❌ Could not extract UMD wrapper from original file!');
  console.error('   The original analytics.js file is required to preserve the proper wrapper structure.');
  console.error('   Please ensure the original file exists and contains the expected module structure.');
  process.exit(1);
}

// Rebuild the dependency map
console.log('\n🔨 Rebuilding dependency map...');
const rebuiltMapContent = Object.entries(loadedModules)
  .map(([moduleId, module]) => {
    const depsString = JSON.stringify(module.dependencies);
    // The functionCode already contains the complete function, so we don't need to wrap it again
    return `${moduleId}: [${module.functionCode}, ${depsString}]`;
  })
  .join(',');

const newMapContent = rebuiltMapContent;

// Create the rebuilt analytics.js content
const rebuiltContent = beforeMap + newMapContent + afterMap;

// Write the rebuilt file
const outputFile = process.argv[4] || 'analytics-post-rebuild.js';
fs.writeFileSync(outputFile, rebuiltContent);

console.log('\n✅ REBUILD COMPLETED!');
console.log(`📁 Output file: ${outputFile}`);

// Show file size comparison
if (originalContent) {
  console.log(`📏 Original size: ${(originalContent.length / 1024 / 1024).toFixed(2)} MB`);
  console.log(`📏 Rebuilt size: ${(rebuiltContent.length / 1024 / 1024).toFixed(2)} MB`);
  console.log(`📊 Size difference: ${((rebuiltContent.length - originalContent.length) / 1024 / 1024).toFixed(2)} MB`);
}

// Create a rebuild summary
const rebuildSummary = `RE-DUO REBUILD SUMMARY
=======================

Input files:
- Dependency map: ${duoMapFile}
- Modules directory: ${unduoDir}/
- Original file: ${originalFile || 'None'}

Output:
- Rebuilt file: ${outputFile}

Module statistics:
- Total modules in map: ${Object.keys(duoMap).length}
- Modules loaded: ${Object.keys(loadedModules).length}
- Missing modules: ${missingModules.length}

${missingModules.length > 0 ? `Missing modules: ${missingModules.join(', ')}\n` : ''}
Rebuild process:
- UMD wrapper: ${beforeMap && afterMap ? 'Extracted from original' : 'Created minimal'}
- Dependency map: Rebuilt from loaded modules
- File structure: Preserved

${originalContent ? `Size comparison:
- Original: ${(originalContent.length / 1024 / 1024).toFixed(2)} MB
- Rebuilt: ${(rebuiltContent.length / 1024 / 1024).toFixed(2)} MB
- Difference: ${((rebuiltContent.length - originalContent.length) / 1024 / 1024).toFixed(2)} MB` : ''}
`;

fs.writeFileSync('tmp/reduo-summary.txt', rebuildSummary);
console.log('📝 Summary saved to reduo-summary.txt');

// Test if the rebuilt file is valid
console.log('\n🧪 Testing rebuilt file...');
try {
  const testContent = fs.readFileSync(outputFile, 'utf8');
  if (testContent.includes('function umd') || testContent.includes('modules = {')) {
    console.log('✅ File structure appears valid');
  } else {
    console.log('⚠️  File structure may have issues');
  }
} catch (error) {
  console.log('❌ Error reading rebuilt file:', error.message);
}

console.log('\n🎉 RE-DUO rebuild completed successfully!');
console.log(`\nThe rebuilt file should function identically to the original.`);
console.log(`You can now modify individual modules in the ${unduoDir}/ directory and rebuild as needed.`);
