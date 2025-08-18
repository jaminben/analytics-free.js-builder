# Makefile for building analytics-free.js bundle
# This automates the entire process from example_config.js to final minified bundle

.PHONY: all clean clean-all extract bundle minify help status

BUILD_DIR := build
FREE_JS := $(BUILD_DIR)/analytics-free.js
FREE_MIN := $(BUILD_DIR)/analytics-free.min.js

# Default target
all: $(FREE_MIN)

# Main target - builds the complete bundle
$(FREE_JS): bundle
	@echo "✅ $(FREE_JS) built successfully!"

# Ensure build dir exists
$(BUILD_DIR):
	@mkdir -p $(BUILD_DIR)

# Extract modules from original analytics.js
extract:
	@echo "🔍 Step 1: Extracting modules from analytics.js..."
	@node un-duo.js analytics.js
	@echo "✅ Module extraction completed"

# Build the bundle with integrations from example_config.js
# Includes the necessary rebuild-dependency-map step
bundle: extract $(BUILD_DIR)
	@echo "🛠️  Step 2: Rebuilding dependency map from example_config.js..."
	@SKIP_REDUO=1 node re-build-dependency-map-from-example-config.js
	@echo "✅ Dependency map rebuilt (duo_map.js, duo_map_cleaned.js)"
	@echo "🔧 Step 3: Adding any missing integrations from ../analytics.js-integrations..."
	@node add-missing-integrations.js
	@echo "✅ Integration addition completed"
	@echo "🔨 Step 4: Rebuilding final bundle..."
	@node re-duo.js duo_map_with_integrations.js analytics.js $(FREE_JS)
	@echo "✅ Bundle rebuild completed: $(FREE_JS)"

# Minify the final bundle
$(FREE_MIN): $(FREE_JS) $(BUILD_DIR)
	@echo "📦 Step 5: Minifying bundle..."
	@node minify.js $(FREE_JS) $(FREE_MIN)

# Clean up intermediate files
clean:
	@echo "🧹 Cleaning up intermediate files..."
	@rm -f duo_map.js duo_map_with_integrations.js duo_map_cleaned.js
	@rm -f analytics-post-rebuild.js analytics-small.js analytics-with-ga4*.js analytics-original.js
	@rm -f reduo-summary.txt unduo-summary.txt
	@rm -rf unduo/
	@echo "✅ Cleanup completed"

# Clean everything including final bundles
clean-all: clean
	@echo "🧹 Cleaning final bundles..."
	@rm -rf $(BUILD_DIR)
	@echo "✅ All files cleaned"

# Show help
help:
	@echo "📋 Available targets:"
	@echo "  all          - Build everything (default)"
	@echo "  extract      - Extract modules from analytics.js"
	@echo "  bundle       - Build bundle with integrations (includes dependency map rebuild)"
	@echo "  minify       - Minify the final bundle"
	@echo "  clean        - Clean intermediate files"
	@echo "  clean-all    - Clean everything including final bundles"
	@echo "  help         - Show this help message"
	@echo ""
	@echo "📁 Output files:"
	@echo "  $(FREE_JS)      - Full bundle with integrations"
	@echo "  $(FREE_MIN)  - Minified version"
	@echo ""
	@echo "🚀 Quick start: make all"

# Show current status
status:
	@echo "📊 Current build status:"
	@echo "  Original analytics.js: $(shell if [ -f analytics.js ]; then echo "✅ $(shell ls -lh analytics.js | awk '{print $$5}')"; else echo "❌ Missing"; fi)"
	@echo "  Module extraction: $(shell if [ -f duo_map.js ]; then echo "✅ $(shell ls -lh duo_map.js | awk '{print $$5}')"; else echo "❌ Not extracted"; fi)"
	@echo "  Final bundle: $(shell if [ -f $(FREE_JS) ]; then echo "✅ $(shell ls -lh $(FREE_JS) | awk '{print $$5}')"; else echo "❌ Not built"; fi)"
	@echo "  Minified bundle: $(shell if [ -f $(FREE_MIN) ]; then echo "✅ $(shell ls -lh $(FREE_MIN) | awk '{print $$5}')"; else echo "❌ Not minified"; fi)"
