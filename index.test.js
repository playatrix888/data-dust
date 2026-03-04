const DataDust = require('./index');

// Mock exec to avoid actual Docker calls
jest.mock('child_process', () => ({
  execSync: jest.fn()
}));

const { execSync } = require('child_process');

describe('DataDust', () => {
  let dd;

  beforeEach(() => {
    dd = new DataDust({ dryRun: true, minAgeDays: 30 });
    execSync.mockClear();
  });

  describe('constructor', () => {
    test('initializes with default options', () => {
      const instance = new DataDust();
      expect(instance.dryRun).toBe(false);
      expect(instance.minAgeDays).toBe(30);
    });

    test('accepts custom options', () => {
      const instance = new DataDust({ dryRun: true, minAgeDays: 60 });
      expect(instance.dryRun).toBe(true);
      expect(instance.minAgeDays).toBe(60);
    });
  });

  describe('exec', () => {
    test('executes shell command and returns output', () => {
      execSync.mockReturnValue('test output');
      const result = dd.exec('echo test');
      expect(execSync).toHaveBeenCalledWith('echo test', { encoding: 'utf-8' });
      expect(result).toBe('test output');
    });

    test('returns empty string on error', () => {
      execSync.mockImplementation(() => {
        throw new Error('Command failed');
      });
      const result = dd.exec('invalid-command');
      expect(result).toBe('');
    });
  });

  describe('getAgeInDays', () => {
    test('calculates age correctly for recent date', () => {
      const dateStr = new Date().toISOString();
      const age = dd.getAgeInDays(dateStr);
      expect(age).toBeLessThan(2);
    });

    test('calculates age correctly for old date', () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 45);
      const age = dd.getAgeInDays(oldDate.toISOString());
      expect(age).toBeGreaterThanOrEqual(44);
      expect(age).toBeLessThanOrEqual(46);
    });

    test('returns 0 for invalid date', () => {
      const age = dd.getAgeInDays('invalid-date');
      expect(age).toBe(0);
    });
  });

  describe('analyzeSafety', () => {
    test('marks unused old volume as safe', () => {
      const volume = {
        type: 'volume',
        name: 'test-vol',
        created: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
        containers: [],
        labels: {}
      };
      const analysis = dd.analyzeSafety(volume);
      expect(analysis.safe).toBe(true);
      expect(analysis.risk).toBe('low');
      expect(analysis.age).toBeGreaterThanOrEqual(44);
    });

    test('marks volume in use as risky', () => {
      const volume = {
        type: 'volume',
        name: 'test-vol',
        created: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
        containers: ['container1'],
        labels: {}
      };
      const analysis = dd.analyzeSafety(volume);
      expect(analysis.safe).toBe(false);
      expect(analysis.risk).toBe('high');
    });

    test('marks volume with keep label as risky', () => {
      const volume = {
        type: 'volume',
        name: 'test-vol',
        created: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
        containers: [],
        labels: { keep: 'true' }
      };
      const analysis = dd.analyzeSafety(volume);
      expect(analysis.risk).toBe('high');
      expect(analysis.reasons).toContain('Marked to keep in labels');
    });

    test('marks recent unused volume as risky', () => {
      const volume = {
        type: 'volume',
        name: 'test-vol',
        created: new Date().toISOString(),
        containers: [],
        labels: {}
      };
      const analysis = dd.analyzeSafety(volume);
      expect(analysis.risk).toBe('medium');
      expect(analysis.reasons.some(r => r.includes('Too recent'))).toBe(true);
    });

    test('marks unused old image as safe', () => {
      const image = {
        type: 'image',
        name: 'test:latest',
        id: 'abc123',
        repository: 'test',
        created: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
        usedBy: []
      };
      const analysis = dd.analyzeSafety(image);
      expect(analysis.risk).toBe('low');
      expect(analysis.reasons.some(r => r.includes('Unused for') && r.includes('days'))).toBe(true);
    });

    test('marks image used by containers as risky', () => {
      const image = {
        type: 'image',
        name: 'test:latest',
        id: 'abc123',
        repository: 'test',
        created: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
        usedBy: ['container1']
      };
      const analysis = dd.analyzeSafety(image);
      expect(analysis.risk).toBe('high');
      expect(analysis.reasons).toContain('Used by running/stopped containers');
    });
  });

  describe('deleteItem', () => {
    test('returns dry run message in dry run mode', () => {
      dd.dryRun = true;
      const volume = { type: 'volume', name: 'test-vol' };
      const result = dd.deleteItem(volume);
      expect(result).toContain('[DRY RUN]');
      expect(result).toContain('test-vol');
    });

    test('executes delete command when not in dry run mode', () => {
      dd.dryRun = false;
      execSync.mockReturnValue('');
      const volume = { type: 'volume', name: 'test-vol' };
      const result = dd.deleteItem(volume);
      expect(execSync).toHaveBeenCalledWith('docker volume rm test-vol', { encoding: 'utf-8' });
      expect(result).toContain('Deleted volume');
    });

    test('handles delete errors gracefully', () => {
      dd.dryRun = false;
      const error = new Error('Volume not found');
      error.message = 'Volume not found';
      execSync.mockImplementation(() => {
        throw error;
      });
      const volume = { type: 'volume', name: 'test-vol' };
      const result = dd.deleteItem(volume);
      expect(result).toContain('Error');
    });
  });

  describe('clean', () => {
    test('deletes all safe items', () => {
      dd.dryRun = false;
      execSync.mockReturnValue('');

      const scanResults = {
        safeToDelete: [
          { type: 'volume', name: 'vol1' },
          { type: 'image', id: 'img1', name: 'img1:latest' }
        ]
      };

      const result = dd.clean(scanResults);
      expect(result.deleted.length).toBe(2);
      expect(result.errors.length).toBe(0);
    });

    test('collects errors from failed deletions', () => {
      dd.dryRun = false;
      const error = new Error('Not found');
      error.message = 'Not found';
      execSync.mockImplementation(() => {
        throw error;
      });

      const scanResults = {
        safeToDelete: [
          { type: 'volume', name: 'vol1' }
        ]
      };

      const result = dd.clean(scanResults);
      expect(result.deleted.length).toBe(0);
      expect(result.errors.length).toBe(1);
    });
  });

  describe('scan', () => {
    test('returns empty results when Docker is not available', () => {
      execSync.mockImplementation(() => {
        throw new Error('Docker not found');
      });

      const results = dd.scan();
      expect(results.volumes).toEqual([]);
      expect(results.images).toEqual([]);
      expect(results.safeToDelete).toEqual([]);
      expect(results.riskItems).toEqual([]);
    });
  });
});
