#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('=== RE-BUILD DEPENDENCY MAP FROM EXAMPLE CONFIG ===\n');

// Step 0: Always restore duo_map.js from scratch to prevent corruption
console.log('🔄 Step 0: Restoring duo_map.js from scratch to prevent corruption...');

// Get analytics.js file path from command line arguments or use default
const analyticsJsPath = process.argv[2] || 'dependencies/analytics-free.js/analytics.js';

try {
  // Run un-duo.js to get a fresh, clean duo_map.js
  execSync(`node un-duo.js "${analyticsJsPath}"`, { stdio: 'inherit' });
  console.log('✅ Restored duo_map.js from scratch');
} catch (error) {
  console.error('❌ Error restoring duo_map.js:', error.message);
  process.exit(1);
}

// Step 1: Load example_config.json and duo_map.js
console.log('\n📋 Step 1: Loading configuration files...');

if (!fs.existsSync('example_config.json')) {
  console.error('❌ example_config.json not found!');
  process.exit(1);
}

if (!fs.existsSync('tmp/duo_map.js')) {
  console.error('❌ tmp/duo_map.js not found! Run un-duo.js first.');
  process.exit(1);
}

// Load the example config (file is JSON content)
let exampleConfig;
try {
  const cfgText = fs.readFileSync('example_config.json', 'utf8');
  const sanitized = cfgText
    // remove block comments /* ... */
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // remove line comments // ...
    .replace(/(^|\s)\/\/.*$/gm, '$1')
    // remove trailing commas before } or ]
    .replace(/,\s*(\}|\])/g, '$1')
    .trim();
  exampleConfig = JSON.parse(sanitized);
} catch (err) {
  console.error('❌ Failed to parse example_config.json as JSON:', err.message);
  process.exit(1);
}
const integrationsToKeep = Object.keys(exampleConfig.integrations || {});

console.log(`✅ Loaded example_config.json with ${integrationsToKeep.length} integrations:`);
integrationsToKeep.forEach(name => console.log(`   - ${name}`));

// Load the duo map
const duoMap = require('./tmp/duo_map.js');
console.log(`✅ Loaded duo_map.js with ${Object.keys(duoMap).length} modules`);

// Step 2: Edit module 3 to only include specified integrations
console.log('\n📝 Step 2: Editing module 3 (integrations list)...');

const module3 = duoMap['3'];
if (!module3) {
  console.error('❌ Module 3 not found in duo_map!');
  process.exit(1);
}

// Create a mapping from integration display names to require names
const integrationNameMapping = {
  'Google Analytics 4 Web': 'google-analytics-4',
  'Google AdWords New': 'adwords',
  'Visual Website Optimizer': 'visual-website-optimizer',
  'HubSpot': 'hubspot',
  'Segment.io': 'segmentio',
  'Amplitude': 'amplitude'
  // Add more mappings as needed
};

// Build the new integrations object for module 3 - only include integrations that actually exist
const newIntegrations = {};
const newModule3Dependencies = {};
const notFoundIntegrations = [];

integrationsToKeep.forEach(configIntegrationName => {
  const requireName = integrationNameMapping[configIntegrationName] || configIntegrationName.toLowerCase().replace(/\s+/g, '-');
  const integrationKey = `analytics.js-integration-${requireName}`;
  
  // Check if this integration actually exists in the original dependencies
  if (module3.dependencies[integrationKey]) {
    newIntegrations[requireName] = `require('analytics.js-integration-${requireName}')`;
    newModule3Dependencies[integrationKey] = module3.dependencies[integrationKey];
    console.log(`   ✅ Found integration: ${configIntegrationName} -> ${requireName} (module ${module3.dependencies[integrationKey]})`);
  } else {
    notFoundIntegrations.push({
      configName: configIntegrationName,
      requireName: requireName,
      integrationKey: integrationKey
    });
    console.log(`   ❌ Integration not found: ${configIntegrationName} -> ${requireName} (${integrationKey})`);
  }
});

// Show summary of not found integrations
if (notFoundIntegrations.length > 0) {
  console.log(`\n📋 INTEGRATIONS NOT FOUND IN ORIGINAL BUNDLE:`);
  notFoundIntegrations.forEach(item => {
    console.log(`   - ${item.configName}`);
    console.log(`     Expected: ${item.integrationKey}`);
    console.log(`     Mapped to: ${item.requireName}`);
  });
  console.log(`\n💡 These integrations may need to be added manually or have different names in the bundle.`);
}

if (Object.keys(newIntegrations).length === 0) {
  console.error('❌ No valid integrations found! Check your example_config.json');
  process.exit(1);
}

// Edit module 3's function code
let module3Code = module3.functionCode;
const integrationsStart = module3Code.indexOf('module.exports = {');
const integrationsEnd = module3Code.lastIndexOf('};');

if (integrationsStart !== -1 && integrationsEnd !== -1) {
  const beforeIntegrations = module3Code.substring(0, integrationsStart);
  const afterIntegrations = module3Code.substring(integrationsEnd + 2);
  
  const newIntegrationsCode = Object.entries(newIntegrations)
    .map(([key, value]) => `  '${key}': ${value}`)
    .join(',\n');
  
  const newModule3Code = beforeIntegrations + 'module.exports = {\n' + newIntegrationsCode + '\n};' + afterIntegrations;
  
  // Update the duo map
  duoMap['3'] = {
    functionCode: newModule3Code,
    dependencies: newModule3Dependencies
  };
  
  console.log(`✅ Updated module 3 with ${Object.keys(newIntegrations).length} integrations`);
  console.log(`✅ Updated module 3 dependencies to only include: ${Object.keys(newModule3Dependencies).join(', ')}`);
} else {
  console.error('❌ Could not find integrations section in module 3');
  process.exit(1);
}

// Step 3: Remove unused integration modules from the duo map
console.log('\n🗑️  Step 3: Removing unused integration modules from duo_map.js...');

// Find all integration modules by looking at module 3's dependencies
const integrationModules = [];
Object.entries(module3.dependencies).forEach(([integrationKey, moduleId]) => {
  if (integrationKey.startsWith('analytics.js-integration-')) {
    const integrationName = integrationKey.replace('analytics.js-integration-', '');
    integrationModules.push({ moduleId: String(moduleId), integrationName, integrationKey });
  }
});

console.log(`📊 Found ${integrationModules.length} integration modules referenced in module 3`);

// Determine which integration modules to keep
// Only keep integrations that we actually included in module 3
const requiredIntegrationNames = Object.keys(newIntegrations);
const modulesToRemove = new Set();

integrationModules.forEach(({ moduleId, integrationName }) => {
  if (!requiredIntegrationNames.includes(integrationName)) {
    modulesToRemove.add(moduleId);
    console.log(`   ❌ Removing integration module ${moduleId} (${integrationName})`);
  } else {
    console.log(`   ✅ Keeping integration module ${moduleId} (${integrationName})`);
  }
});

// Remove the unused integration modules
modulesToRemove.forEach(moduleId => {
  delete duoMap[moduleId];
});

console.log(`✅ Removed ${modulesToRemove.size} unused integration modules from duo_map.js`);

// Step 3.5: Clean up module 3's dependencies to remove references to deleted modules
console.log('\n🧹 Step 3.5: Cleaning up module 3 dependencies...');

// Get the current module 3 after we've updated it
const currentModule3 = duoMap['3'];
const cleanedDependencies = {};

// Only keep dependencies that still exist in the duo map
Object.entries(currentModule3.dependencies).forEach(([integrationKey, moduleId]) => {
  if (duoMap[moduleId]) {
    cleanedDependencies[integrationKey] = moduleId;
    console.log(`   ✅ Keeping dependency: ${integrationKey} -> module ${moduleId}`);
  } else {
    console.log(`   🗑️  Removing deleted dependency: ${integrationKey} -> module ${moduleId} (no longer exists)`);
  }
});

// Update module 3 with cleaned dependencies
duoMap['3'] = {
  functionCode: currentModule3.functionCode,
  dependencies: cleanedDependencies
};

console.log(`✅ Cleaned module 3 dependencies: ${Object.keys(cleanedDependencies).length} valid dependencies remaining`);

// Step 4: Keep all remaining modules to preserve requirement mappings
console.log('\n🔒 Step 4: Preserving remaining modules to maintain requirement mappings...');
console.log(`✅ Keeping all ${Object.keys(duoMap).length} remaining modules to preserve dependency integrity`);

// Step 5: Save the updated duo map (and optionally rebuild)
console.log('\n💾 Step 5: Saving updated dependency map');

// Create a new duo_map.js with the updated modules - use the exact same format as un-duo.js
const duoMapContent = `// Dependency map extracted from analytics.js
// Generated by re-build-dependency-map-from-example-config.js

const duoMap = ${JSON.stringify(duoMap, null, 2)};

module.exports = duoMap;
`;

fs.writeFileSync('tmp/duo_map_cleaned.js', duoMapContent);
console.log('✅ Created duo_map_cleaned.js');

// Update the original duo_map.js with the updated version
fs.writeFileSync('tmp/duo_map.js', duoMapContent);
console.log('✅ Updated duo_map.js');

// Optional: run re-duo, unless skipped by env flag
if (process.env.SKIP_REDUO === '1') {
  console.log('\n⏭️  Skipping internal re-duo step (SKIP_REDUO=1)');
  console.log('\n✅ Script completed successfully!');
  console.log('📁 Files created:');
  console.log('   - duo_map_cleaned.js (backup of cleaned map)');
  console.log('   - duo_map.js (updated map)');
  process.exit(0);
}

console.log('\n🔨 Running re-duo.js to rebuild analytics-small.js...');

try {
  // Create a backup of the original analytics.js
  fs.copyFileSync('analytics.js', 'analytics-original.js');
  console.log('✅ Created backup: analytics-original.js');
  
  // Run re-duo.js
  execSync('node re-duo.js analytics.js', { stdio: 'inherit' });
  
  // Rename the output to analytics-small.js
  if (fs.existsSync('analytics-post-rebuild.js')) {
    fs.renameSync('analytics-post-rebuild.js', 'analytics-small.js');
    console.log('✅ Created analytics-small.js');
  }
  
  // Get file sizes for comparison
  const originalSize = fs.statSync('analytics-original.js').size;
  const smallSize = fs.statSync('analytics-small.js').size;
  const reduction = ((originalSize - smallSize) / originalSize * 100).toFixed(1);
  
  console.log('\n📊 REBUILD COMPLETED SUCCESSFULLY!');
  console.log(`   Original size: ${(originalSize / 1024).toFixed(1)} KB`);
  console.log(`   Small size: ${(smallSize / 1024).toFixed(1)} KB`);
  console.log(`   Size reduction: ${reduction}%`);
  console.log(`   Modules kept: ${Object.keys(duoMap).length}`);
  
} catch (error) {
  console.error('❌ Error running re-duo.js:', error.message);
  process.exit(1);
}

console.log('\n✅ Script completed successfully!');
console.log('📁 Files created:');
console.log('   - duo_map_cleaned.js (backup of cleaned map)');
console.log('   - analytics-original.js (backup of original)');
console.log('   - analytics-small.js (optimized version)');
console.log('\n💡 Note: This approach preserves all modules to maintain requirement mappings.');
console.log('   The size reduction comes from removing unused integrations from module 3.');
console.log('   Only integrations that actually exist in the original bundle are included.');
