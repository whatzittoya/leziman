import { google } from 'googleapis';
import { getCredential } from './credentials';

export interface GoogleSheetConfig {
  spreadsheetId: string;
  range: string;
}

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: process.env.GOOGLE_CLIENT_EMAIL,
    private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    project_id: process.env.GOOGLE_PROJECT_ID,
  },
  scopes: SCOPES,
});

export async function submitToGoogleSheet<T extends Record<string, unknown>>(
  data: T,
  config: GoogleSheetConfig
): Promise<void> {
  const credentials = await getCredential();
  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets']
  });

  const sheets = google.sheets({ version: 'v4', auth });

  try {
    await sheets.spreadsheets.values.append({
      spreadsheetId: config.spreadsheetId,
      range: config.range,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [Object.values(data)]
      }
    });
  } catch (error) {
    console.error('Error submitting data to sheet:', error);
    throw error;
  }
}

export async function readFromGoogleSheet(config: GoogleSheetConfig): Promise<string[][]> {
  const credentials = await getCredential();
  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
  });

  const sheets = google.sheets({ version: 'v4', auth });

  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: config.spreadsheetId,
      range: config.range,
    });

    const values = response.data.values;
    if (!values || values.length === 0) {
      return [];
    }

    return values;
  } catch (error) {
    console.error('Error reading data from sheet:', error);
    throw error;
  }
}

export async function updateGoogleSheet({
  spreadsheetId,
  range,
  value,
}: {
  spreadsheetId: string;
  range: string;
  value: string;
}) {
  try {
    const credentials = await getCredential();
    const auth = new google.auth.JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/spreadsheets']
    });
    const sheets = google.sheets({ version: 'v4', auth });

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: range,
      valueInputOption: "RAW",
      requestBody: {
        values: [[value]],
      },
    });
  } catch (error) {
    console.error("Error updating Google Sheet:", error);
    throw error;
  }
}

export async function batchUpdateGoogleSheet({
  spreadsheetId,
  updates
}: {
  spreadsheetId: string;
  updates: Array<{ range: string; value: string | number | boolean }>;
}) {
  try {
    const credentials = await getCredential();
    const auth = new google.auth.JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/spreadsheets']
    });
    const sheets = google.sheets({ version: 'v4', auth });

    const valueRanges = updates.map(update => ({
      range: update.range,
      values: [[update.value]]
    }));

    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: 'RAW',
        data: valueRanges
      }
    });
  } catch (error) {
    console.error("Error batch updating Google Sheet:", error);
    throw error;
  }
}
