#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('=== ADD MISSING INTEGRATIONS ===\n');

// Step 1: Load the rebuilt dependency map
console.log('📋 Step 1: Loading rebuilt dependency map...');

if (!fs.existsSync('tmp/duo_map.js')) {
  console.error('❌ tmp/duo_map.js not found! Run un-duo.js first.');
  process.exit(1);
}

const duoMap = require('./tmp/duo_map.js');
console.log(`✅ Loaded dependency map with ${Object.keys(duoMap).length} modules`);

// Step 2: Load example_config.json to see what integrations we want
console.log('\n📋 Step 2: Loading example configuration...');

if (!fs.existsSync('example_config.json')) {
  console.error('❌ example_config.json not found!');
  process.exit(1);
}

let exampleConfig;
try {
  const cfgText = fs.readFileSync('example_config.json', 'utf8');
  const sanitized = cfgText
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '$1')
    .replace(/,\s*(\}|\])/g, '$1')
    .trim();
  exampleConfig = JSON.parse(sanitized);
} catch (err) {
  console.error('❌ Failed to parse example_config.json:', err.message);
  process.exit(1);
}

const integrationsToKeep = Object.keys(exampleConfig.integrations || {});
console.log(`✅ Found ${integrationsToKeep.length} integrations in config:`);
integrationsToKeep.forEach(name => console.log(`   - ${name}`));

// Step 3: Check which integrations are missing from the dependency map
console.log('\n🔍 Step 3: Checking for missing integrations...');

const integrationNameMapping = {
  'Google Analytics 4 Web': 'google-analytics-4',
  'Google AdWords New': 'adwords',
  'Visual Website Optimizer': 'visual-website-optimizer',
  'HubSpot': 'hubspot',
  'Segment.io': 'segmentio',
  'Amplitude': 'amplitude',
  'Google Analytics': 'google-analytics',
  'Bing Ads': 'bing-ads'
};

const missingIntegrations = [];
const existingIntegrations = [];

integrationsToKeep.forEach(configIntegrationName => {
  const requireName = integrationNameMapping[configIntegrationName] || configIntegrationName.toLowerCase().replace(/\s+/g, '-');
  const integrationKey = `analytics.js-integration-${requireName}`;
  
  // Check if this integration exists in the current duo map
  const existingModule = Object.entries(duoMap).find(([moduleId, module]) => {
    return module.functionCode && module.functionCode.includes(`require('${integrationKey}')`);
  });
  
  if (existingModule) {
    existingIntegrations.push({
      configName: configIntegrationName,
      requireName: requireName,
      integrationKey: integrationKey,
      moduleId: existingModule[0]
    });
    console.log(`   ✅ Found existing: ${configIntegrationName} -> ${requireName} (module ${existingModule[0]})`);
  } else {
    missingIntegrations.push({
      configName: configIntegrationName,
      requireName: requireName,
      integrationKey: integrationKey
    });
    console.log(`   ❌ Missing: ${configIntegrationName} -> ${requireName} (${integrationKey})`);
  }
});

console.log(`\n📊 Summary:`);
console.log(`   Existing integrations: ${existingIntegrations.length}`);
console.log(`   Missing integrations: ${missingIntegrations.length}`);

if (missingIntegrations.length === 0) {
  console.log('\n🎉 All integrations are already present! No action needed.');
  process.exit(0);
}

// Step 4: Look for missing integrations in ../analytics.js-integrations/integrations
console.log('\n🔍 Step 4: Searching for missing integrations in ../analytics.js-integrations/integrations...');

const integrationsLibPath = path.resolve('../analytics.js-integrations/integrations');
if (!fs.existsSync(integrationsLibPath)) {
  console.error(`❌ Integrations library not found at: ${integrationsLibPath}`);
  console.log('💡 Expected path: ../analytics.js-integrations/integrations');
  process.exit(1);
}

console.log(`✅ Found integrations library at: ${integrationsLibPath}`);

// Step 5: Try to load missing integrations
console.log('\n📥 Step 5: Loading missing integrations...');

const newModules = {};
let nextModuleId = Math.max(...Object.keys(duoMap).map(Number)) + 1;

// Function to recursively resolve dependencies
function resolveDependencies(integrationCode, integrationPath, visited = new Set()) {
  const dependencies = {};
  
  // Extract all require statements
  const requireMatches = integrationCode.match(/require\(['"]([^'"]+)['"]\)/g);
  if (requireMatches) {
    requireMatches.forEach(match => {
      const depName = match.match(/require\(['"]([^'"]+)['"]\)/)[1];
      
      // Skip if we've already processed this dependency
      if (visited.has(depName)) return;
      visited.add(depName);
      
      console.log(`     🔍 Checking dependency: ${depName}`);
      
      // Check if this dependency is already in our duo map
      const existingDep = Object.entries(duoMap).find(([moduleId, module]) => {
        return module.functionCode && module.functionCode.includes(`require('${depName}')`);
      });
      
      if (existingDep) {
        console.log(`       ✅ Found existing dependency: ${depName} -> module ${existingDep[0]}`);
        dependencies[depName] = existingDep[0];
      } else {
        // Try to find this dependency in the integrations library
        let depPath = null;
        
        // Check if it's a relative path
        if (depName.startsWith('.')) {
          depPath = path.resolve(integrationPath, '..', depName);
        } else if (depName.startsWith('analytics.js-integration-')) {
          // It's another integration
          const integrationName = depName.replace('analytics.js-integration-', '');
          depPath = path.join(integrationsLibPath, integrationName);
        } else if (depName === '@segment/analytics.js-integration') {
          // Map to ./integrations which is already in the bundle
          console.log(`       🔄 Mapping @segment/analytics.js-integration to ./integrations`);
          dependencies[depName] = 166;
          return;
        } else if (depName === 'reject') {
          // Create a simple reject utility function
          console.log(`       🔧 Creating reject utility function`);
          const rejectCode = `function(require, module, exports) {
  module.exports = function reject(obj) {
    var ret = {};
    for (var key in obj) {
      if (obj[key]) ret[key] = obj[key];
    }
    return ret;
  };
}`;
          const rejectModuleId = nextModuleId++;
          newModules[rejectModuleId] = {
            functionCode: rejectCode,
            dependencies: {}
          };
          dependencies[depName] = rejectModuleId;
          return;
        } else {
          // It's an external package, we'll need to handle this differently
          console.log(`       ⚠️  External dependency: ${depName} (will need manual resolution)`);
          dependencies[depName] = 'external';
          return;
        }
        
        if (depPath && fs.existsSync(depPath)) {
          console.log(`       📁 Found dependency path: ${depPath}`);
          
          // Look for entry point
          const possibleEntryPoints = [
            path.join(depPath, 'index.js'),
            path.join(depPath, 'lib/index.js'),
            path.join(depPath, 'main.js'),
            path.join(depPath, 'lib/main.js')
          ];
          
          let depEntryPoint = null;
          for (const ep of possibleEntryPoints) {
            if (fs.existsSync(ep)) {
              depEntryPoint = ep;
              break;
            }
          }
          
          if (depEntryPoint) {
            try {
              console.log(`       📖 Loading dependency: ${depEntryPoint}`);
              const depCode = fs.readFileSync(depEntryPoint, 'utf8');
              
              // Recursively resolve this dependency's dependencies
              const depDeps = resolveDependencies(depCode, depPath, visited);
              
              // Add this dependency as a new module
              const depModuleId = nextModuleId++;
              newModules[depModuleId] = {
                functionCode: depCode,
                dependencies: depDeps
              };
              
              dependencies[depName] = depModuleId;
              console.log(`       ✅ Added dependency module: ${depName} -> module ${depModuleId}`);
              
            } catch (error) {
              console.log(`       ❌ Failed to load dependency ${depName}: ${error.message}`);
              dependencies[depName] = 'error';
            }
          } else {
            console.log(`       ❌ No entry point found for dependency: ${depName}`);
            dependencies[depName] = 'missing';
          }
        } else {
          console.log(`       ❌ Dependency not found: ${depName}`);
          dependencies[depName] = 'missing';
        }
      }
    });
  }
  
  return dependencies;
}

missingIntegrations.forEach(integration => {
  const integrationPath = path.join(integrationsLibPath, integration.requireName);
  
  if (fs.existsSync(integrationPath)) {
    console.log(`   🔍 Found integration directory: ${integration.requireName}`);
    
    // Look for index.js or main entry point
    const possibleEntryPoints = [
      path.join(integrationPath, 'index.js'),
      path.join(integrationPath, 'lib/index.js'),
      path.join(integrationPath, 'main.js')
    ];
    
    let entryPoint = null;
    for (const ep of possibleEntryPoints) {
      if (fs.existsSync(ep)) {
        entryPoint = ep;
        break;
      }
    }
    
    if (entryPoint) {
      try {
        console.log(`   📖 Loading: ${entryPoint}`);
        
        // Read the integration file
        const integrationCode = fs.readFileSync(entryPoint, 'utf8');
        
        // Resolve all dependencies recursively
        console.log(`   🔗 Resolving dependencies for ${integration.requireName}...`);
        const dependencies = resolveDependencies(integrationCode, integrationPath);
        
        // Create a new module entry
        // Wrap the integration code in the proper function wrapper
        const wrappedCode = `function(require, module, exports) {\n${integrationCode}\n}`;
        
        const newModule = {
          functionCode: wrappedCode,
          dependencies: dependencies
        };
        
        // Add to new modules
        newModules[nextModuleId] = newModule;
        
        console.log(`   ✅ Added integration: ${integration.configName} -> module ${nextModuleId}`);
        console.log(`   📊 Dependencies: ${Object.keys(dependencies).length}`);
        Object.entries(dependencies).forEach(([depName, depId]) => {
          console.log(`     - ${depName} -> ${depId}`);
        });
        
        nextModuleId++;
        
      } catch (error) {
        console.log(`   ❌ Failed to load ${integration.requireName}: ${error.message}`);
      }
    } else {
      console.log(`   ❌ No entry point found for ${integration.requireName}`);
    }
  } else {
    console.log(`   ❌ Integration directory not found: ${integration.requireName}`);
  }
});

// Step 6: Update the dependency map with new modules
if (Object.keys(newModules).length > 0) {
  console.log('\n💾 Step 6: Updating dependency map with new modules...');
  
  // Add new modules to the duo map
  Object.assign(duoMap, newModules);
  
  // Update module 3 to include the new integrations
  const module3 = duoMap['3'];
  if (module3) {
    let module3Code = module3.functionCode;
    const integrationsStart = module3Code.indexOf('module.exports = {');
    const integrationsEnd = module3Code.lastIndexOf('};');
    
    if (integrationsStart !== -1 && integrationsEnd !== -1) {
      const beforeIntegrations = module3Code.substring(0, integrationsStart);
      const afterIntegrations = module3Code.substring(integrationsEnd + 2);
      
      // Add new integrations to module 3
      const newIntegrationsCode = missingIntegrations.map(integration => {
        return `  '${integration.requireName}': require('analytics.js-integration-${integration.requireName}')`;
      }).join(',\n');
      
      if (newIntegrationsCode) {
        const currentIntegrations = module3Code.substring(integrationsStart, integrationsEnd + 2);
        const updatedIntegrations = currentIntegrations.replace(
          /};$/,
          `,\n${newIntegrationsCode}\n};`
        );
        
        const newModule3Code = beforeIntegrations + updatedIntegrations + afterIntegrations;
        
        // Update module 3
        duoMap['3'] = {
          functionCode: newModule3Code,
          dependencies: {
            ...module3.dependencies,
            ...Object.fromEntries(
              missingIntegrations.map(integration => [
                `analytics.js-integration-${integration.requireName}`,
                Object.keys(newModules).find(id => 
                  newModules[id].functionCode.includes('Google Analytics 4')
                )
              ])
            )
          }
        };
        
        console.log(`✅ Updated module 3 with new integrations`);
      }
    }
  }
  
  // Save the updated dependency map
  const updatedDuoMapContent = `// Dependency map with added integrations
// Generated by add-missing-integrations.js

const duoMap = ${JSON.stringify(duoMap, null, 2)};

module.exports = duoMap;
`;

  fs.writeFileSync('tmp/duo_map_with_integrations.js', updatedDuoMapContent);
console.log('✅ Created duo_map_with_integrations.js');
  
  console.log(`\n📊 Final Summary:`);
  console.log(`   Original modules: ${Object.keys(duoMap).length - Object.keys(newModules).length}`);
  console.log(`   New modules added: ${Object.keys(newModules).length}`);
  console.log(`   Total modules: ${Object.keys(duoMap).length}`);
  
} else {
  console.log('\n⚠️  No new integrations were added.');
}

console.log('\n✅ Script completed!');
console.log('\n💡 Next steps:');
console.log('   1. Review duo_map_with_integrations.js');
console.log('   2. Run re-duo.js to rebuild analytics.js with new integrations');
console.log('   3. Test the rebuilt bundle');
