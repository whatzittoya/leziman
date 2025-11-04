import { google } from 'googleapis';
import { submitToGoogleSheet } from '../google-sheet';
import { getCredential } from '../credentials';

// Mock the googleapis module
jest.mock('googleapis', () => ({
  google: {
    sheets: jest.fn().mockImplementation((version: string) => ({
      spreadsheets: {
        values: {
          append: jest.fn()
        }
      }
    })),
    auth: {
      JWT: jest.fn().mockImplementation(() => ({
        // Mock JWT instance
      }))
    }
  }
}));

// Mock the credentials module
jest.mock('../credentials', () => ({
  getCredential: jest.fn()
}));

describe('Google Sheets API', () => {
  const mockCredentials = {
    client_email: 'test@example.com',
    private_key: 'test-private-key'
  };

  const mockConfig = {
    spreadsheetId: 'test-sheet-id',
    range: 'Test Sheet!A:B'
  };

  const mockData = {
    name: 'John Doe',
    age: 30
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (getCredential as jest.Mock).mockResolvedValue(mockCredentials);
    (google.sheets('v4').spreadsheets.values.append as jest.Mock).mockResolvedValue({
      data: { success: true }
    });
  });

  it('should successfully submit data to Google Sheets', async () => {
    await submitToGoogleSheet(mockData, mockConfig);

    expect(getCredential).toHaveBeenCalled();
    expect(google.sheets('v4').spreadsheets.values.append).toHaveBeenCalledWith(
      expect.objectContaining({
        spreadsheetId: mockConfig.spreadsheetId,
        range: mockConfig.range,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [['John Doe', 30]]
        }
      }),
      {}
    );
  });

  it('should handle errors when submitting data', async () => {
    const mockError = new Error('API Error');
    (google.sheets('v4').spreadsheets.values.append as jest.Mock).mockRejectedValue(mockError);

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    await expect(submitToGoogleSheet(mockData, mockConfig)).rejects.toThrow(mockError);
    expect(consoleSpy).toHaveBeenCalledWith(
      'Error submitting data to sheet:',
      mockError
    );

    consoleSpy.mockRestore();
  });
}); 