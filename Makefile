# Makefile for building analytics-free.js bundle
# This automates the entire process from example_config.json to final minified bundle

.PHONY: all clean clean-all deps extract bundle minify help status test clean-test

BUILD_DIR := build
TMP_DIR := tmp
FREE_JS := $(BUILD_DIR)/analytics-free.js
FREE_MIN := $(BUILD_DIR)/analytics-free.min.js
ANALYTICS_JS := dependencies/analytics-free.js/analytics.js
INTEGRATIONS_PATH := dependencies/analytics.js-integrations

# Default target
all: $(FREE_MIN)

# Ensure dependencies are checked out
deps:
	@echo "📦 Checking dependencies..."
	@if [ ! -d "$(INTEGRATIONS_PATH)" ]; then \
		echo "❌ analytics.js-integrations not found. Run: git clone https://github.com/segmentio/analytics.js-integrations.git dependencies/"; \
		exit 1; \
	fi
	@if [ ! -d "dependencies/analytics-free.js" ]; then \
		echo "❌ analytics-free.js not found. Run: git clone https://github.com/jaminben/analytics-free.js.git dependencies/"; \
		exit 1; \
	fi
	@if [ ! -f "$(ANALYTICS_JS)" ]; then \
		echo "❌ analytics.js not found in dependencies/analytics-free.js/"; \
		exit 1; \
	fi
	@echo "✅ Dependencies verified"

# Main target - builds the complete bundle
$(FREE_JS): bundle
	@echo "✅ $(FREE_JS) built successfully!"

# Ensure build dir exists
$(BUILD_DIR):
	@mkdir -p $(BUILD_DIR)

# Extract modules from original analytics.js
extract: deps
	@echo "🔍 Step 1: Extracting modules from $(ANALYTICS_JS)..."
	@node un-duo.js $(ANALYTICS_JS)
	@echo "✅ Module extraction completed"

# Build the bundle with integrations from example_config.json
# Includes the necessary rebuild-dependency-map step
bundle: extract $(BUILD_DIR)
	@echo "🛠️  Step 2: Rebuilding dependency map from example_config.json..."
	@SKIP_REDUO=1 node re-build-dependency-map-from-example-config.js
	@echo "✅ Dependency map rebuilt (tmp/duo_map.js, tmp/duo_map_cleaned.js)"
	@echo "🔧 Step 3: Adding any missing integrations from $(INTEGRATIONS_PATH)..."
	@INTEGRATIONS_LIB_PATH=$(INTEGRATIONS_PATH) node add-missing-integrations.js
	@echo "✅ Integration addition completed"
	@echo "🔨 Step 4: Rebuilding final bundle..."
	@node re-duo.js $(TMP_DIR)/duo_map_with_integrations.js $(ANALYTICS_JS) $(FREE_JS)
	@echo "✅ Bundle rebuild completed: $(FREE_JS)"

# Minify the final bundle using terser
$(FREE_MIN): $(FREE_JS) $(BUILD_DIR)
	@echo "📦 Step 5: Minifying bundle using terser..."
	@npx terser $(FREE_JS) --compress --mangle --output $(FREE_MIN)
	@echo "✅ Minification completed: $(FREE_MIN)"

# Test the built bundle by starting a local server
test: $(FREE_JS)
	@echo "🧪 Starting test server for example.html..."
	@echo "🌐 Server will be available at: http://localhost:8000/example.html"
	@echo "📱 Opening browser to test page..."
	@echo "⏹️  Press Ctrl+C to stop the server"
	@python3 -m http.server 8000 &
	@sleep 2
	@open http://localhost:8000/example.html || xdg-open http://localhost:8000/example.html || echo "Please manually open: http://localhost:8000/example.html"
	@echo "✅ Test server started! The page should open in your browser."
	@echo "💡 To stop the server, run: make clean-test"

# Stop the test server
clean-test:
	@echo "🛑 Stopping test server..."
	@pkill -f 'python3 -m http.server 8000' || echo "No test server found to stop"
	@echo "✅ Test server stopped"

# Clean up intermediate files
clean:
	@echo "🧹 Cleaning up intermediate files..."
	@rm -f $(TMP_DIR)/duo_map.js $(TMP_DIR)/duo_map_with_integrations.js $(TMP_DIR)/duo_map_cleaned.js
	@rm -f $(TMP_DIR)/analytics-post-rebuild.js $(TMP_DIR)/analytics-small.js $(TMP_DIR)/analytics-with-ga4*.js $(TMP_DIR)/analytics-original.js
	@rm -f $(TMP_DIR)/reduo-summary.txt $(TMP_DIR)/unduo-summary.txt
	@rm -rf $(TMP_DIR)/unduo/
	@echo "✅ Cleanup completed"

# Clean everything including final bundles
clean-all: clean
	@echo "🧹 Cleaning final bundles..."
	@rm -rf $(BUILD_DIR)
	@echo "✅ All files cleaned"

# Clean dependencies (use with caution)
clean-deps:
	@echo "🧹 Cleaning dependencies..."
	@rm -rf dependencies/
	@echo "✅ Dependencies cleaned"

# Show help
help:
	@echo "📋 Available targets:"
	@echo "  all          - Build everything (default)"
	@echo "  deps         - Check/verify dependencies"
	@echo "  extract      - Extract modules from analytics.js"
	@echo "  bundle       - Build bundle with integrations (includes dependency map rebuild)"
	@echo "  minify       - Minify the final bundle (using terser)"
	@echo "  test         - Start test server and open example.html in browser"
	@echo "  clean-test   - Stop the test server"
	@echo "  clean        - Clean intermediate files"
	@echo "  clean-all    - Clean everything including final bundles"
	@echo "  clean-deps   - Clean dependencies (use with caution)"
	@echo "  help         - Show this help message"
	@echo ""
	@echo "📁 Output files:"
	@echo "  $(FREE_JS)      - Full bundle with integrations"
	@echo "  $(FREE_MIN)  - Minified version"
	@echo ""
	@echo "📦 Dependencies:"
	@echo "  $(ANALYTICS_JS)"
	@echo "  $(INTEGRATIONS_PATH)"
	@echo ""
	@echo "🚀 Quick start: make all"

# Show current status
status:
	@echo "📊 Current build status:"
	@echo "  Dependencies: $(shell if [ -d "dependencies/analytics-free.js" ] && [ -d "dependencies/analytics.js-integrations" ]; then echo "✅ Ready"; else echo "❌ Missing"; fi)"
	@echo "  Original analytics.js: $(shell if [ -f "$(ANALYTICS_JS)" ]; then echo "✅ $(shell ls -lh $(ANALYTICS_JS) | awk '{print $$5}')"; else echo "❌ Missing"; fi)"
	@echo "  Module extraction: $(shell if [ -f $(TMP_DIR)/duo_map.js ]; then echo "✅ $(shell ls -lh $(TMP_DIR)/duo_map.js | awk '{print $$5}')"; else echo "❌ Not extracted"; fi)"
	@echo "  Final bundle: $(shell if [ -f $(FREE_JS) ]; then echo "✅ $(shell ls -lh $(FREE_JS) | awk '{print $$5}')"; else echo "❌ Not built"; fi)"
	@echo "  Minified bundle: $(shell if [ -f $(FREE_MIN) ]; then echo "✅ $(shell ls -lh $(FREE_MIN) | awk '{print $$5}')"; else echo "❌ Not minified"; fi)"
