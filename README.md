# DataDust 🧹

A smart CLI tool that automatically finds old, unused Docker volumes and images and cleans them up based on intelligent safety analysis.

## Features

- **Smart Safety Analysis**: Uses intelligent criteria to determine what's safe to delete
- **Age-Based Cleanup**: Only removes resources older than a configurable threshold (default: 30 days)
- **Usage Detection**: Checks if volumes/images are in use by containers
- **Label Protection**: Respects `keep: true` labels to prevent accidental deletion
- **Dry Run Mode**: Preview what would be deleted without actually deleting
- **JSON Export**: Export scan results for review or automation
- **Colorful Output**: Clear, readable terminal output with status indicators

## Installation

```bash
# From npm
npm install -g data-dust

# Or clone and install locally
git clone <repo-url>
cd data-dust
npm install
npm link
```

## Usage

### Basic scan (no changes)
```bash
data-dust
```

### Dry run - see what would be deleted
```bash
data-dust --dry-run
```

### Clean items older than 60 days
```bash
data-dust --min-age 60
```

### Export results to JSON
```bash
data-dust --output results.json
```

### Auto-confirm cleanup (no prompts)
```bash
data-dust --yes
```

### Combine options
```bash
data-dust --dry-run --min-age 45 --output scan.json
```

## Safety Criteria

DataDust considers an item **safe to delete** when:

1. ✅ Older than the minimum age threshold (default: 30 days)
2. ✅ Not currently used by any containers
3. ✅ Not marked with `keep: true` label

Items are **kept (risky)** when:

- ⚠️ Currently in use by running or stopped containers
- ⚠️ Marked with `keep: true` in labels
- ⚠️ Official images that are recent (medium risk)
- ⚠️ Younger than the minimum age threshold

## Examples

### Scan and review
```bash
$ data-dust --dry-run

🧹 DataDust - Docker Cleanup Tool

📊 Summary:
   Volumes: 12
   Images: 45
   Safe to delete: 8
   Keep (risky): 49

✅ Safe to delete (8):
   📦 old-project-data - 2.1GB - 67d old
   📦 temp-build-vol - 450MB - 89d old
   🐳 node:16-alpine-old - 180MB - 134d old
   ...

⚠️  Keep - risky to delete (49):
   In use by containers: 15
   Marked to keep in labels: 3
   Official image (recent): 31
```

### Clean with confirmation
```bash
$ data-dust --min-age 60

Proceed with cleanup? (y/N): y

✅ Cleanup complete!
   Deleted: 5 item(s)
```

### Export for review
```bash
$ data-dust --dry-run --output cleanup-plan.json
Results exported to cleanup-plan.json
```

## Protecting Important Resources

To prevent DataDust from deleting important volumes or images, add a label:

```bash
# Protect a volume
docker volume label important-data keep=true

# Protect an image during build
docker build --label keep=true -t myapp .
```

## How It Works

1. **Scan**: Lists all Docker volumes and images
2. **Analyze**: Checks each item against safety criteria
3. **Report**: Shows what can be safely deleted and what should be kept
4. **Clean**: (with confirmation) Deletes only safe items

## Safety Features

- **Never deletes in-use resources**: Containers using volumes/images are protected
- **Age threshold**: Only resources older than N days are considered
- **Dry run mode**: Always preview before actual deletion
- **Confirmation prompt**: Required unless `--yes` is specified
- **Label protection**: Use `keep: true` to explicitly protect resources

## Requirements

- Node.js 14+
- Docker installed and running
- Appropriate Docker permissions (to list and delete resources)

## License

MIT

## Contributing

Contributions welcome! Please read the contributing guidelines and submit pull requests.

## Disclaimer

Always use `--dry-run` first to review what will be deleted. DataDust uses intelligent heuristics but you should verify the cleanup plan before executing.
