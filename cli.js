#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const ora = require('ora');
const DataDust = require('./index');
const fs = require('fs');

const program = new Command();

program
  .name('data-dust')
  .description('Clean up unused Docker volumes and images safely')
  .version('1.0.0');

program
  .option('-d, --dry-run', 'Show what would be deleted without actually deleting')
  .option('-m, --min-age <days>', 'Minimum age in days to consider cleanup', '30')
  .option('-o, --output <file>', 'Export scan results to JSON file')
  .option('-y, --yes', 'Auto-confirm cleanup without prompting')
  .parse();

const options = program.opts();

// Initialize DataDust
const dd = new DataDust({
  dryRun: options.dryRun,
  minAgeDays: parseInt(options.minAge),
  outputFile: options.output
});

// Main workflow
async function main() {
  console.log(chalk.cyan.bold('\n🧹 DataDust - Docker Cleanup Tool\n'));

  // Scan phase
  const spinner = ora('Scanning Docker volumes and images...').start();
  const results = dd.scan();
  spinner.stop();

  // Display results
  displayResults(results);

  // Export if requested
  if (options.output) {
    spinner = ora('Exporting results...').start();
    const exportResult = dd.exportResults(results, options.output);
    spinner.succeed(exportResult);
  }

  // Cleanup phase
  if (results.safeToDelete.length === 0) {
    console.log(chalk.green('\n✨ Everything looks clean! No safe items to delete.\n'));
    return;
  }

  if (options.dryRun) {
    console.log(chalk.yellow('\n⚠️  Dry run mode - no actual deletions performed.\n'));
    return;
  }

  // Confirm cleanup
  if (!options.yes) {
    console.log(chalk.yellow(`\nAbout to delete ${results.safeToDelete.length} item(s).`));
    console.log(chalk.gray('Use --yes to skip confirmation or --dry-run to preview.\n'));

    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    const answer = await new Promise(resolve => {
      rl.question(chalk.cyan('Proceed with cleanup? (y/N): '), resolve);
    });
    rl.close();

    if (answer.toLowerCase() !== 'y') {
      console.log(chalk.gray('\nCleanup cancelled.\n'));
      return;
    }
  }

  // Perform cleanup
  spinner = ora('Cleaning up...').start();
  const cleanup = dd.clean(results);
  spinner.stop();

  // Display cleanup results
  console.log(chalk.green(`\n✅ Cleanup complete!`));
  console.log(chalk.green(`   Deleted: ${cleanup.deleted.length} item(s)`));

  if (cleanup.errors.length > 0) {
    console.log(chalk.red(`   Errors: ${cleanup.errors.length}`));
    cleanup.errors.forEach(err => console.log(chalk.gray(`     - ${err}`)));
  }

  console.log();
}

function displayResults(results) {
  // Summary
  console.log(chalk.bold('📊 Summary:'));
  console.log(`   Volumes: ${results.volumes.length}`);
  console.log(`   Images: ${results.images.length}`);
  console.log(`   Safe to delete: ${chalk.green(results.safeToDelete.length)}`);
  console.log(`   Keep (risky): ${chalk.yellow(results.riskItems.length)}\n`);

  // Safe to delete
  if (results.safeToDelete.length > 0) {
    console.log(chalk.green.bold(`✅ Safe to delete (${results.safeToDelete.length}):`));
    results.safeToDelete.forEach(item => {
      const icon = item.type === 'volume' ? '📦' : '🐳';
      const name = item.name || item.name;
      const size = item.size || 'N/A';
      const age = item.analysis.age;
      console.log(`   ${icon} ${chalk.cyan(name)} - ${chalk.gray(size)} - ${chalk.gray(`${age}d old`)}`);
    });
    console.log();
  }

  // Risk items (summary)
  if (results.riskItems.length > 0) {
    console.log(chalk.yellow.bold(`⚠️  Keep - risky to delete (${results.riskItems.length}):`));
    const summary = {};
    results.riskItems.forEach(item => {
      const reason = item.analysis.reasons[0] || 'Unknown';
      summary[reason] = (summary[reason] || 0) + 1;
    });
    Object.entries(summary).forEach(([reason, count]) => {
      console.log(`   ${chalk.yellow(reason)}: ${count}`);
    });
    console.log();
  }
}

main().catch(error => {
  console.error(chalk.red(`\n❌ Error: ${error.message}\n`));
  process.exit(1);
});
