# Analytics.js Custom Bundle Builder

A toolkit for creating custom, lightweight analytics.js bundles with only the integrations you need.

## Overview

This repository helps you build a customized version of Segment's analytics.js library that includes only the specific integrations you want to use. Instead of loading the full 400+ KB analytics.js bundle with all integrations, you can create a much smaller bundle (typically 50-70% smaller) containing only your required integrations.

## Quick Start

### Prerequisites

- Node.js (v14 or higher)
- Python 3 (for local testing server)
- The analytics.js source code in `dependencies/analytics-free.js/`
- Integration source code in `dependencies/analytics.js-integrations/` (optional, for missing integrations)

### Basic Usage

1. **Configure your integrations** by copying the template:
    * you can also get your exact settings by looking at the response from settings in your chrome developer tool after segment is loaded.
   ```bash
   cp example_config.json.template example_config.json
   ```

2. **Edit `example_config.json`** with your actual integration settings:
   ```json
   {
     "integrations": {
       "Google Analytics": {
         "trackingId": "YOUR_GA_TRACKING_ID"
       },
       "Amplitude": {
         "apiKey": "YOUR_AMPLITUDE_API_KEY"
       }
     }
   }
   ```

3. **Build your custom bundle**:
   ```bash
   make all
   ```

4. **Test your bundle locally**:
   ```bash
   make test
   ```

## Available Commands

| Command | Description |
|---------|-------------|
| `make all` | Complete build process: extract → bundle → minify |
| `make deps` | Download/update dependencies |
| `make extract` | Extract modules from original analytics.js |
| `make bundle` | Build custom bundle based on config |
| `make minify` | Minify the bundle using terser |
| `make test` | Start local server and open test page |
| `make clean-test` | Stop the test server |
| `make clean` | Clean temporary files |
| `make clean-all` | Clean everything including build output |
| `make status` | Show current build status |
| `make help` | Show all available commands |

## Build Process

The build process consists of several steps:

### 1. Module Extraction (`make extract`)
- Analyzes the original analytics.js file
- Extracts individual modules into `tmp/unduo/` directory
- Creates a dependency map in `tmp/duo_map.js`

### 2. Bundle Creation (`make bundle`)
- Reads your `example_config.json` configuration
- Filters the dependency map to include only needed integrations
- Adds any missing integrations from the integrations library
- Rebuilds analytics.js with only your specified integrations

### 3. Minification (`make minify`)
- Uses terser to compress the bundle
- Typically achieves 50-60% size reduction
- Creates `build/analytics-free.min.js`

## File Structure

```
analytics-free.js-builder/
├── build/                          # Output directory
│   ├── analytics-free.js           # Custom bundle
│   └── analytics-free.min.js       # Minified bundle
├── tmp/                            # Temporary work files
│   ├── unduo/                      # Extracted modules
│   ├── duo_map.js                  # Dependency map
│   └── *.txt                       # Build summaries
├── dependencies/                   # Source libraries
│   ├── analytics-free.js/          # Analytics.js source
│   └── analytics.js-integrations/  # Integration source
├── example_config.json             # Your integration config
├── example_config.json.template    # Configuration template
└── example.html                    # Test page
```

## Configuration

### Integration Settings

Edit `example_config.json` to specify which integrations you want:

```json
{
  "integrations": {
    "Google Analytics": {
      "trackingId": "UA-XXXXXXXX-X"
    },
    "Amplitude": {
      "apiKey": "your-amplitude-api-key"
    },
    "HubSpot": {
      "portalId": "your-hubspot-portal-id"
    }
  }
}
```

### Supported Integrations

The builder supports all integrations that are available in the source analytics.js bundle. Common integrations include:

- Google Analytics
- Google Analytics 4
- Amplitude
- HubSpot
- Mixpanel
- Facebook Pixel
- Google Ads
- Bing Ads
- And many more...

## Testing

### Local Testing

Use the built-in test server:

```bash
make test
```

This will:
- Start a Python HTTP server on port 8000
- Automatically open http://localhost:8000/example.html
- Load your custom bundle and configuration
- Show console logs for debugging

### Integration Testing

The test page (`example.html`) automatically:
- Loads your `example_config.json` configuration
- Initializes analytics with your custom bundle
- Provides console feedback about loaded integrations

Check the browser console for:
- ✅ Configuration loading success
- ✅ Analytics initialization
- ✅ Integration count and status

## Advanced Usage

### Adding Missing Integrations

If an integration isn't available in the base analytics.js, the builder can automatically add it from the integrations library:

1. Ensure `dependencies/analytics.js-integrations/` contains the integration source
2. Add the integration to your `example_config.json`
3. Run `make bundle` - it will automatically detect and add missing integrations

### Custom Integration Paths

You can specify custom paths for dependencies:

```bash
INTEGRATIONS_LIB_PATH=/path/to/integrations make bundle
```

### Debugging

Enable verbose output during build:

```bash
make status  # Check current build state
make clean && make all  # Clean rebuild
```

Check build summaries in `tmp/`:
- `tmp/unduo-summary.txt` - Module extraction details
- `tmp/reduo-summary.txt` - Bundle rebuild details

## Size Optimization

### Before vs After

Typical size improvements:

| Bundle Type | Size | Reduction |
|-------------|------|-----------|
| Original analytics.js | ~400 KB | - |
| Custom bundle (5 integrations) | ~255 KB | ~36% |
| Minified custom bundle | ~131 KB | ~67% |

### Best Practices

1. **Only include needed integrations** - Each integration adds ~10-50 KB
2. **Use the minified version** in production
3. **Test thoroughly** after building
4. **Keep dependencies updated** for security and performance

## Troubleshooting

### Common Issues

**"duo_map.js not found"**
```bash
make extract  # Re-extract modules
```

**"Integration not found"**
- Check integration name spelling in config
- Ensure integration exists in source bundle
- Check if integration library is available

**"Address already in use" (port 8000)**
```bash
make clean-test  # Stop existing server
# Or manually: lsof -ti:8000 | xargs kill -9
```

**Build fails**
```bash
make clean-all  # Clean everything
make deps       # Re-download dependencies
make all        # Rebuild
```

### Getting Help

1. Check `make status` for current build state
2. Review build logs in terminal output
3. Check summary files in `tmp/` directory
4. Ensure all dependencies are properly installed

## Development

### Scripts

- `un-duo.js` - Extracts modules from analytics.js
- `re-build-dependency-map-from-example-config.js` - Filters dependency map
- `add-missing-integrations.js` - Adds missing integrations
- `re-duo.js` - Rebuilds analytics.js from modules

### Contributing

When making changes:

1. Test with `make clean-all && make all`
2. Verify test page works: `make test`
3. Check all integrations load correctly
4. Ensure minification produces valid output

## License

This toolkit is for building custom versions of analytics.js. Please respect the original licenses of:
- Segment's analytics.js library
- Individual integration libraries
- Any dependencies used

---

**Note**: Always test your custom bundle thoroughly before deploying to production. Ensure all required integrations are working as expected.
