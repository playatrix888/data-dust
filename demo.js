#!/usr/bin/env node

/**
 * Demo script to showcase DataDust functionality
 * This creates mock Docker resources for testing
 */

const DataDust = require('./index');
const chalk = require('chalk');

console.log(chalk.cyan.bold('\n🧹 DataDust Demo\n'));

// Initialize DataDust
const dd = new DataDust({
  dryRun: true,
  minAgeDays: 30
});

// Create mock data to demonstrate analysis
console.log(chalk.yellow('Analyzing sample Docker resources...\n'));

const sampleVolumes = [
  {
    type: 'volume',
    name: 'old-project-data',
    driver: 'local',
    mountpoint: '/var/lib/docker/volumes/old-project-data/_data',
    created: new Date(Date.now() - 67 * 24 * 60 * 60 * 1000).toISOString(),
    size: '2.1GB',
    containers: [],
    labels: {}
  },
  {
    type: 'volume',
    name: 'active-app-storage',
    driver: 'local',
    mountpoint: '/var/lib/docker/volumes/active-app-storage/_data',
    created: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
    size: '850MB',
    containers: ['app-container-1', 'app-container-2'],
    labels: { keep: 'true' }
  },
  {
    type: 'volume',
    name: 'temp-build-artifacts',
    driver: 'local',
    mountpoint: '/var/lib/docker/volumes/temp-build-artifacts/_data',
    created: new Date(Date.now() - 89 * 24 * 60 * 60 * 1000).toISOString(),
    size: '450MB',
    containers: [],
    labels: {}
  }
];

const sampleImages = [
  {
    type: 'image',
    id: 'sha256:abc123def456',
    name: 'node:16-alpine-old',
    repository: 'node',
    tag: '16-alpine-old',
    created: new Date(Date.now() - 134 * 24 * 60 * 60 * 1000).toISOString(),
    size: '180MB',
    usedBy: []
  },
  {
    type: 'image',
    id: 'sha256:xyz789ghi012',
    name: 'library/redis:7.0',
    repository: 'library/redis',
    tag: '7.0',
    created: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    size: '120MB',
    usedBy: ['redis-container']
  },
  {
    type: 'image',
    id: 'sha256:lmn345opq678',
    name: 'myapp:build-42',
    repository: 'myapp',
    tag: 'build-42',
    created: new Date(Date.now() - 56 * 24 * 60 * 60 * 1000).toISOString(),
    size: '340MB',
    usedBy: []
  }
];

// Analyze each item
console.log(chalk.bold('📦 Volumes Analysis:'));
sampleVolumes.forEach(vol => {
  const analysis = dd.analyzeSafety(vol);
  const statusIcon = analysis.risk === 'low' ? '✅' : '⚠️';
  const riskColor = analysis.risk === 'low' ? chalk.green : analysis.risk === 'high' ? chalk.red : chalk.yellow;
  console.log(`  ${statusIcon} ${chalk.cyan(vol.name)}`);
  console.log(`     Size: ${vol.size} | Age: ${analysis.age}d | Risk: ${riskColor(analysis.risk)}`);
  console.log(`     Reasons: ${analysis.reasons.join(', ')}\n`);
});

console.log(chalk.bold('🐳 Images Analysis:'));
sampleImages.forEach(img => {
  const analysis = dd.analyzeSafety(img);
  const statusIcon = analysis.risk === 'low' ? '✅' : '⚠️';
  const riskColor = analysis.risk === 'low' ? chalk.green : analysis.risk === 'high' ? chalk.red : chalk.yellow;
  console.log(`  ${statusIcon} ${chalk.cyan(img.name)}`);
  console.log(`     Size: ${img.size} | Age: ${analysis.age}d | Risk: ${riskColor(analysis.risk)}`);
  console.log(`     Reasons: ${analysis.reasons.join(', ')}\n`);
});

// Simulate cleanup
const safeToDelete = [...sampleVolumes, ...sampleImages].filter(item => {
  const analysis = dd.analyzeSafety(item);
  return analysis.risk === 'low';
});

console.log(chalk.bold(`\n✅ Safe to delete (${safeToDelete.length}):`));
safeToDelete.forEach(item => {
  const result = dd.deleteItem(item);
  console.log(`  ${result}`);
});

console.log(chalk.gray('\n--- Dry run complete. No actual deletions performed. ---\n'));
