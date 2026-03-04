# DataDust - Quick Start Guide

## What is DataDust?

DataDust is a CLI tool that safely cleans up unused Docker volumes and images. It uses intelligent analysis to determine what's safe to delete based on:
- Age (default: 30+ days old)
- Usage (not in use by containers)
- Labels (respects `keep: true` protection)

## Installation

```bash
# Local installation
cd data-dust
npm install
npm link

# Or global installation
npm install -g data-dust
```

## Quick Commands

### See what would be deleted (safe preview)
```bash
data-dust --dry-run
```

### Clean up items older than 60 days
```bash
data-dust --min-age 60
```

### Export results to JSON
```bash
data-dust --dry-run --output cleanup-plan.json
```

### Auto-confirm cleanup (no prompts)
```bash
data-dust --yes
```

## Run Demo

See how DataDust works with sample data:
```bash
node demo.js
```

## Run Tests

```bash
npm test
```

## Safety Features

✅ **Never deletes in-use resources** - Containers using volumes/images are protected
✅ **Age threshold** - Only resources older than N days are considered
✅ **Dry run mode** - Always preview before actual deletion
✅ **Confirmation prompt** - Required unless `--yes` is specified
✅ **Label protection** - Use `keep: true` to explicitly protect resources

## Protect Important Resources

```bash
# Protect a volume
docker volume label important-data keep=true

# Protect an image during build
docker build --label keep=true -t myapp .
```

## Project Structure

```
data-dust/
├── cli.js           # CLI entry point with commander.js
├── index.js         # Core DataDust class
├── index.test.js    # Jest test suite (19 tests)
├── demo.js          # Demo with sample data
├── package.json     # Dependencies and scripts
├── README.md        # Full documentation
└── LICENSE          # MIT license
```

## Development

```bash
# Install dependencies
npm install

# Run tests
npm test

# Run demo
node demo.js

# Link globally for testing
npm link
data-dust --help
```

## License

MIT - Free to use and modify
