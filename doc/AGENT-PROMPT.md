

I need you to create an `automation-guide.json` file for automated web documentation. This file will be used by a Puppeteer-based crawler to navigate through a web application and capture screenshots for documentation.

### Target Application
- **App Name**: [APP NAME]
- **Base URL**: [BASE URL]
- **Login URL**: [LOGIN PATH]
- **Description**: [APP DESCRIPTION]
- **login info**: 
 "username": "whosendall@gmail.com",
  "password": "admin123",
### User Roles
[List the user roles in the application, e.g., admin, user, manager]

### Features to Document
[List the features/workflows you want to document, e.g.:]
1. Login 
2. go to lke page
3. upload file (only show dialog)
4. copy file (search transdormasi then copy first file)
5. delete file
6. compare to previous year
7. copy file from preovious to current

---

### Output Format

Create a JSON file with this exact structure:

```json
{
  "app": {
    "name": "",
    "description": "",
    "baseUrl": "",
    "loginUrl": "",
    "version": ""
  },
  "testAccounts": {
    "role_name": {
      "email": "",
      "role": "",
      "category": ""
    }
  },
  "searchSequences": [
    {
      "id": "search-indicator",
      "name": "Search by indicator",
      "description": "Open search, type indicator keyword, select result to navigate to question/indicator row.",
      "keywordExample": "",
      "stepsSummary": "Click Search → fill keyword → wait results → click result → row highlighted",
      "featureIds": [],
      "stepIndices": []
    },
    {
      "id": "search-file",
      "name": "Search by file name",
      "description": "Open search, type file name (or part), select result to navigate to row containing that file.",
      "keywordExample": "",
      "stepsSummary": "Click Search → fill file name → wait results → click result → row highlighted",
      "featureIds": [],
      "stepIndices": []
    }
  ],
  "features": [
    {
      "id": "",
      "name": "",
      "description": "",
      "url": "",
      "navigation": "",
      "role": "",
      "steps": [],
      "fields": [],
      "modals": [],
      "expectedOutcome": ""
    }
  ]
}
```

---

### Step Structure

Each step in the `steps` array has this structure:

```json
{
  "step": 1,
  "action": "navigate|click|fill_field|fill_fields|select|upload|wait|scroll",
  "target": "[What element/page]",
  "description": "[Human readable description]",
  "xpath": "[XPath selector - required for most actions]",
  "url": "[URL path - for navigate action]",
  "value": "[Value to input - for fill_field/select]",
  "timeout": 10000,
  "screenshot": true,
  "screenshotDescription": "[Description for documentation]",
  "searchType": "indicator|file"
}
```

**Optional step field for search flows:**
- `searchType`: `"indicator"` | `"file"` — Set on steps that are part of a search flow so the automation knows whether the step is searching for an **indicator** (question/section text) or a **file** (file name). Use for steps: opening search dialog, filling search input, waiting for results, clicking a result, waiting for row highlight.

### Screenshot Fields (IMPORTANT)

| Field | Type | Description |
|-------|------|-------------|
| `screenshot` | boolean | Set to `true` to capture screenshot after this step. Default is `false`. |
| `screenshotDescription` | string | Description of what the screenshot shows (for documentation). Only used when `screenshot: true`. |

**Screenshot Guidelines:**
- Only add `screenshot: true` to steps that show important UI states
- Good screenshots: form displays, success messages, data tables, modal dialogs
- Skip screenshots for: intermediate clicks, field inputs (unless showing validation)
- Keep total screenshots per feature to 3-6 for clean documentation

---

### Available Actions

#### 1. `navigate` - Go to a URL
```json
{
  "step": 1,
  "action": "navigate",
  "target": "Login page",
  "url": "/login",
  "description": "Navigate to login page",
  "screenshot": true,
  "screenshotDescription": "Login page with Google OAuth button"
}
```

#### 2. `click` - Click an element
```json
{
  "step": 2,
  "action": "click",
  "target": "Submit button",
  "xpath": "//button[@type='submit']",
  "description": "Click the submit button"
}
```

#### 3. `fill_field` - Fill a single input field
```json
{
  "step": 3,
  "action": "fill_field",
  "target": "Email input",
  "xpath": "//input[@name='email']",
  "value": "test@example.com",
  "description": "Enter email address"
}
```

#### 4. `fill_fields` - Fill multiple fields (uses fields array definition)
```json
{
  "step": 4,
  "action": "fill_fields",
  "target": "Profile form fields",
  "description": "Fill all profile form fields",
  "screenshot": true,
  "screenshotDescription": "Profile form with all fields filled"
}
```

#### 5. `select` - Select dropdown option
```json
{
  "step": 5,
  "action": "select",
  "target": "Country dropdown",
  "xpath": "//select[@name='country']",
  "value": "Indonesia",
  "description": "Select country"
}
```

#### 6. `upload` - File upload (optional)
```json
{
  "step": 6,
  "action": "upload",
  "target": "Document upload",
  "xpath": "//input[@type='file']",
  "description": "Upload supporting document"
}
```

#### 7. `wait` - Wait for element to appear
```json
{
  "step": 7,
  "action": "wait",
  "target": "Success message",
  "xpath": "//div[contains(@class, 'success')]",
  "timeout": 5000,
  "description": "Wait for success notification",
  "screenshot": true,
  "screenshotDescription": "Success notification after form submission"
}
```

#### 8. `scroll` - Scroll to element
```json
{
  "step": 8,
  "action": "scroll",
  "target": "Comments section",
  "xpath": "//div[@id='comments']",
  "description": "Scroll to comments section",
  "screenshot": true,
  "screenshotDescription": "Comments section showing user feedback"
}
```

---

### Search Sequences and Indicators

When the app has a global search that can find **indicators** (questions/sections) or **files** by keyword:

1. **`searchSequences`** (top-level array): Document each search flow.
   - `id`: kebab-case (e.g. `search-indicator`, `search-file`).
   - `name`, `description`: Human-readable.
   - `keywordExample`: Example keyword used in the guide (e.g. `"transformasi"`, `"fisip"`).
   - `stepsSummary`: Short summary of the step order for docs.
   - `featureIds`: Feature IDs that use this sequence (e.g. `["copy-file", "search-indicator-and-file"]`).
   - `stepIndices`: 1-based step numbers in that feature that implement this sequence (optional, for reference).

2. **`searchType`** (on steps): For each step that is part of a search flow, set:
   - `"indicator"`: step is part of searching by indicator/question text.
   - `"file"`: step is part of searching by file name.

Order of operations in combined flows: typically **search indicator first** (navigate to question), then **search file** (navigate to file row) if the feature needs both.

---

### XPath Guidelines

Use these patterns for reliable XPath selectors:

```
By name attribute:     //input[@name='email']
By id attribute:       //button[@id='submit']
By type attribute:     //input[@type='password']
By text content:       //button[contains(text(), 'Submit')]
By partial text:       //h1[contains(., 'Dashboard')]
By role attribute:     //div[@role='dialog']
By class (partial):    //div[contains(@class, 'modal')]
First of many:         (//div[contains(@class, 'card')])[1]
Combined conditions:   //button[@type='submit' and contains(., 'Save')]
```

**Priority order for XPath selection:**
1. `@name` attribute (most stable)
2. `@id` attribute
3. `@role` attribute
4. Text content with `contains()`
5. `@class` attribute (least stable, avoid if possible)

---

### Field Definition Format

For forms, document each field:

```json
{
  "name": "fieldName",
  "label": "Human Label",
  "xpath": "//input[@name='fieldName']",
  "type": "text|textarea|email|tel|number|date|select|file",
  "required": true,
  "tab": "Tab Name (if form has tabs)",
  "options": ["Option1", "Option2"]
}
```

---

### Modal Definition Format

For popup dialogs:

```json
{
  "name": "Modal Name",
  "trigger": "What action opens this modal",
  "xpath": "//div[@role='dialog']",
  "fields": ["field1", "field2"]
}
```

---

### Rules

1. **Feature IDs**: Use kebab-case (e.g., `create-user`, `edit-profile`)
2. **Step numbers**: Must be sequential starting from 1
3. **Login first**: If auth is required, make login the first feature
4. **Add waits**: After navigation and form submissions
5. **Role field**: Must match a key in testAccounts or be "public"
6. **Descriptions**: Write clear, human-readable descriptions for each step
7. **Screenshots**: Only set `screenshot: true` for key UI states (3-6 per feature)
8. **Search flows**: If the app has search-by-indicator or search-by-file, add `searchSequences` and set `searchType` on the relevant steps in features

---

### Example Feature with Screenshots

```json
{
  "id": "create-task",
  "name": "Create New Task",
  "description": "Create a new task in the system",
  "url": "/tasks",
  "navigation": "Dashboard → Tasks → New Task button",
  "role": "user",
  "steps": [
    {
      "step": 1,
      "action": "navigate",
      "target": "Tasks page",
      "url": "/tasks",
      "description": "Navigate to tasks list",
      "screenshot": true,
      "screenshotDescription": "Tasks list page showing existing tasks"
    },
    {
      "step": 2,
      "action": "click",
      "target": "New Task button",
      "xpath": "//button[contains(., 'New Task')]",
      "description": "Click new task button"
    },
    {
      "step": 3,
      "action": "wait",
      "target": "Task form modal",
      "xpath": "//div[@role='dialog']",
      "description": "Wait for modal to open",
      "screenshot": true,
      "screenshotDescription": "New task modal with empty form"
    },
    {
      "step": 4,
      "action": "fill_field",
      "target": "Task title",
      "xpath": "//input[@name='title']",
      "value": "Test Task Title",
      "description": "Enter task title"
    },
    {
      "step": 5,
      "action": "fill_field",
      "target": "Task description",
      "xpath": "//textarea[@name='description']",
      "value": "This is a test task description",
      "description": "Enter task description"
    },
    {
      "step": 6,
      "action": "select",
      "target": "Priority dropdown",
      "xpath": "//select[@name='priority']",
      "value": "high",
      "description": "Select priority level",
      "screenshot": true,
      "screenshotDescription": "Task form filled with all required fields"
    },
    {
      "step": 7,
      "action": "click",
      "target": "Save button",
      "xpath": "//button[@type='submit']",
      "description": "Save the task"
    },
    {
      "step": 8,
      "action": "wait",
      "target": "Success notification",
      "xpath": "//div[contains(@class, 'toast')]",
      "timeout": 5000,
      "description": "Wait for success message",
      "screenshot": true,
      "screenshotDescription": "Success toast showing task created"
    }
  ],
  "fields": [...],
  "modals": [...],
  "expectedOutcome": "Task created and appears in task list"
}
```

**Note**: This feature has 8 steps but only 4 screenshots, capturing:
1. Initial state (task list)
2. Form modal opened
3. Form filled (before submit)
4. Success confirmation

---

### Your Task

Based on the application information provided above, create a complete `automation-guide.json` file that:

1. Covers all listed features
2. Uses correct XPath selectors for the UI elements
3. Includes appropriate wait steps after navigations and submissions
4. Documents all form fields
5. Documents any modal dialogs
6. **Adds `screenshot: true` only for key UI states (3-6 per feature)**
7. **Includes meaningful `screenshotDescription` for each screenshot**
8. **When the app has search-by-indicator or search-by-file:** adds `searchSequences` (with id, name, description, keywordExample, stepsSummary, featureIds, stepIndices) and sets `searchType` (`"indicator"` or `"file"`) on each step that is part of those search flows
9. Follows the exact JSON structure specified

Please provide the complete JSON output.

## PROMPT END

---

## Usage Instructions

1. Copy everything between "PROMPT START" and "PROMPT END"
2. Fill in the bracketed sections `[...]` with your app's information
3. Paste to another AI agent (Claude, GPT, etc.)
4. The agent will generate the automation-guide.json for your app
5. Review and adjust XPath selectors as needed by testing in browser DevTools
