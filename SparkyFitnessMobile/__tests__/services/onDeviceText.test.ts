jest.mock('../../modules/on-device-nutrition', () => ({
  __esModule: true,
  default: {
    isAvailable: jest.fn(),
    isTextAvailable: jest.fn(),
    writeText: jest.fn(),
    parseFoodText: jest.fn(),
  },
}));
jest.mock('../../src/services/LogService', () => ({ addLog: jest.fn() }));

import { createSummaryFacts } from '@workspace/shared';
import i18n from '../../src/localization/i18n';
import mockModuleImport from '../../modules/on-device-nutrition';
import {
  isOnDeviceTextAvailable,
  parseFoodTextOnDevice,
  writeVettedText,
} from '../../src/services/onDeviceText';

const mockModule = jest.mocked(mockModuleImport!);
const facts = createSummaryFacts({ lines: ['Calories eaten so far: 900.'] });
const options = { maxTokens: 60, maxLength: 200 };

beforeEach(() => {
  jest.clearAllMocks();
  mockModule.isTextAvailable!.mockReturnValue(true);
});

describe('writeVettedText', () => {
  it('returns a reply that passes the vet', async () => {
    mockModule.writeText!.mockResolvedValue('You have eaten 900 calories.');
    await expect(writeVettedText(facts, 'be brief', options)).resolves.toBe(
      'You have eaten 900 calories.'
    );
  });

  it('retries once after an invented number, then gives up', async () => {
    mockModule.writeText!.mockResolvedValue('You have eaten 901 calories.');
    await expect(
      writeVettedText(facts, 'be brief', options)
    ).resolves.toBeNull();
    expect(mockModule.writeText).toHaveBeenCalledTimes(2);
  });

  it('uses the second attempt when the first fails the vet', async () => {
    mockModule
      .writeText!.mockResolvedValueOnce('Eaten 901.')
      .mockResolvedValueOnce('Eaten 900 so far.');
    await expect(writeVettedText(facts, 'be brief', options)).resolves.toBe(
      'Eaten 900 so far.'
    );
  });

  it('returns null when the model throws or is unavailable', async () => {
    mockModule.writeText!.mockRejectedValue(new Error('guardrail'));
    await expect(
      writeVettedText(facts, 'be brief', options)
    ).resolves.toBeNull();
    mockModule.isTextAvailable!.mockReturnValue(false);
    expect(isOnDeviceTextAvailable()).toBe(false);
    mockModule.writeText!.mockClear();
    await expect(
      writeVettedText(facts, 'be brief', options)
    ).resolves.toBeNull();
    expect(mockModule.writeText).not.toHaveBeenCalled();
  });
});

describe('writeVettedText language', () => {
  it('writes nothing in a language the vet cannot check', async () => {
    const restore = jest.replaceProperty(i18n, 'resolvedLanguage', 'fr');
    try {
      await expect(
        writeVettedText(facts, 'be brief', options)
      ).resolves.toBeNull();
      expect(mockModule.writeText).not.toHaveBeenCalled();
    } finally {
      restore.restore();
    }
  });
});

describe('parseFoodTextOnDevice', () => {
  it('returns grounded items', async () => {
    mockModule.parseFoodText!.mockResolvedValue([
      { name: 'eggs', quantity: 2, unit: null },
      { name: 'toast', quantity: null, unit: null },
    ]);
    const items = await parseFoodTextOnDevice('two eggs and toast');
    expect(items).toHaveLength(2);
  });

  it('returns null when the model invents a food', async () => {
    mockModule.parseFoodText!.mockResolvedValue([
      { name: 'eggs', quantity: 2, unit: null },
      { name: 'bacon', quantity: null, unit: null },
    ]);
    await expect(
      parseFoodTextOnDevice('two eggs and toast')
    ).resolves.toBeNull();
  });

  it('returns null when unavailable or the model rejects', async () => {
    mockModule.parseFoodText!.mockRejectedValue(new Error('x'));
    await expect(
      parseFoodTextOnDevice('two eggs and toast')
    ).resolves.toBeNull();
    mockModule.isTextAvailable!.mockReturnValue(false);
    await expect(
      parseFoodTextOnDevice('two eggs and toast')
    ).resolves.toBeNull();
  });
});
