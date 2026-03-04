const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * DataDust - Docker cleanup tool with LLM safety analysis
 */
class DataDust {
  constructor(options = {}) {
    this.dryRun = options.dryRun || false;
    this.minAgeDays = options.minAgeDays || 30;
    this.outputFile = options.outputFile || null;
    this.safeToDelete = [];
    this.riskItems = [];
  }

  /**
   * Execute shell command and return output
   */
  exec(cmd) {
    try {
      return execSync(cmd, { encoding: 'utf-8' }).trim();
    } catch (error) {
      return '';
    }
  }

  /**
   * Get all Docker volumes with metadata
   */
  getVolumes() {
    const volumes = [];
    try {
      const output = this.exec('docker volume ls --format "{{.Name}}"');
      const names = output.split('\n').filter(Boolean);

      for (const name of names) {
        const inspect = this.exec(`docker volume inspect ${name} --format '{{json .}}'`);
        if (inspect) {
          const data = JSON.parse(inspect);
          const usage = this.getVolumeUsage(name);
          const containers = this.getVolumeContainers(name);

          volumes.push({
            type: 'volume',
            name: data.Name,
            driver: data.Driver,
            mountpoint: data.Mountpoint,
            created: data.CreatedAt,
            size: usage,
            containers: containers,
            labels: data.Labels || {}
          });
        }
      }
    } catch (error) {
      // Silent fail
    }
    return volumes;
  }

  /**
   * Get volume disk usage
   */
  getVolumeUsage(volumeName) {
    try {
      const output = this.exec(`du -sh $(docker volume inspect ${volumeName} --format '{{.Mountpoint}}') 2>/dev/null`);
      return output.split('\t')[0] || 'Unknown';
    } catch (error) {
      return 'Unknown';
    }
  }

  /**
   * Get containers using a volume
   */
  getVolumeContainers(volumeName) {
    try {
      const output = this.exec(`docker ps -a --filter volume=${volumeName} --format "{{.Names}}"`);
      return output.split('\n').filter(Boolean);
    } catch (error) {
      return [];
    }
  }

  /**
   * Get all Docker images with metadata
   */
  getImages() {
    const images = [];
    try {
      const output = this.exec('docker images --format "{{.ID}}\t{{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}\t{{.Size}}"');
      const lines = output.split('\n').filter(Boolean);

      for (const line of lines) {
        const [id, repo, tag, created, size] = line.split('\t');
        const usedBy = this.getImageUsedBy(id);

        images.push({
          type: 'image',
          id: id,
          name: `${repo}:${tag}`,
          repository: repo,
          tag: tag,
          created: created,
          size: size,
          usedBy: usedBy
        });
      }
    } catch (error) {
      // Silent fail
    }
    return images;
  }

  /**
   * Get containers using an image
   */
  getImageUsedBy(imageId) {
    try {
      const output = this.exec(`docker ps -a --filter ancestor=${imageId} --format "{{.Names}}"`);
      return output.split('\n').filter(Boolean);
    } catch (error) {
      return [];
    }
  }

  /**
   * Calculate age in days from a date string
   */
  getAgeInDays(dateStr) {
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) {
        return 0;
      }
      const now = new Date();
      const diffTime = Math.abs(now - date);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Determine if an item is likely safe to delete
   */
  analyzeSafety(item) {
    const age = this.getAgeInDays(item.created);
    const isOld = age >= this.minAgeDays;

    // Safety criteria
    const hasContainers = item.containers && item.containers.length > 0;
    const hasUsedBy = item.usedBy && item.usedBy.length > 0;
    const hasLabels = item.labels && Object.keys(item.labels).length > 0;
    const isOfficial = item.type === 'image' && item.repository &&
      (item.repository.includes('library/') || item.repository.includes('official'));

    // Risk factors
    let risk = 'low';
    const reasons = [];

    // High risk factors
    if (hasContainers || hasUsedBy) {
      risk = 'high';
      reasons.push(item.type === 'volume' ? 'In use by containers' : 'Used by running/stopped containers');
    }

    if (hasLabels && item.labels.keep === 'true') {
      risk = 'high';
      reasons.push('Marked to keep in labels');
    }

    // Medium risk factors
    if (isOfficial && item.type === 'image' && !isOld) {
      if (risk !== 'high') {
        risk = 'medium';
      }
      reasons.push('Official image (recent)');
    }

    // Low risk factors (safe to delete)
    if (isOld && !hasContainers && !hasUsedBy && risk === 'low') {
      reasons.push(`Unused for ${age}+ days`);
    } else if (!isOld) {
      risk = risk === 'low' ? 'medium' : risk;
      reasons.push(`Too recent (${age}d old)`);
    }

    return {
      safe: risk === 'low',
      risk: risk,
      age: age,
      reasons: reasons
    };
  }

  /**
   * Scan and analyze all Docker resources
   */
  scan() {
    const results = {
      volumes: [],
      images: [],
      totalSize: '0',
      safeToDelete: [],
      riskItems: []
    };

    const volumes = this.getVolumes();
    const images = this.getImages();

    // Analyze volumes
    for (const volume of volumes) {
      const analysis = this.analyzeSafety(volume);
      const item = { ...volume, analysis };
      results.volumes.push(item);

      if (analysis.safe) {
        results.safeToDelete.push(item);
      } else {
        results.riskItems.push(item);
      }
    }

    // Analyze images
    for (const image of images) {
      const analysis = this.analyzeSafety(image);
      const item = { ...image, analysis };
      results.images.push(item);

      if (analysis.safe) {
        results.safeToDelete.push(item);
      } else {
        results.riskItems.push(item);
      }
    }

    return results;
  }

  /**
   * Delete a volume or image
   */
  deleteItem(item) {
    if (this.dryRun) {
      return `[DRY RUN] Would delete ${item.type}: ${item.name || item.id}`;
    }

    try {
      if (item.type === 'volume') {
        execSync(`docker volume rm ${item.name}`, { encoding: 'utf-8' });
        return `Deleted volume: ${item.name}`;
      } else if (item.type === 'image') {
        execSync(`docker rmi ${item.id}`, { encoding: 'utf-8' });
        return `Deleted image: ${item.name}`;
      }
    } catch (error) {
      return `Error deleting ${item.type}: ${error.message}`;
    }
  }

  /**
   * Clean all safe items
   */
  clean(scanResults) {
    const deleted = [];
    const errors = [];

    for (const item of scanResults.safeToDelete) {
      const result = this.deleteItem(item);
      if (result.startsWith('Error')) {
        errors.push(result);
      } else {
        deleted.push(result);
      }
    }

    return { deleted, errors };
  }

  /**
   * Export results to JSON file
   */
  exportResults(results, filepath) {
    try {
      fs.writeFileSync(filepath, JSON.stringify(results, null, 2));
      return `Results exported to ${filepath}`;
    } catch (error) {
      return `Error exporting results: ${error.message}`;
    }
  }
}

module.exports = DataDust;
