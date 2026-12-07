# Creating automation-guide.json for Other Apps

This document explains how to create an `automation-guide.json` file to automate documentation for any web application.

---

## File Structure Overview

```json
{
  "app": { ... },           // App configuration
  "testAccounts": { ... },  // Test accounts by role
  "features": [ ... ]       // List of features to automate
}
```

---

## 1. App Configuration

Define basic information about your target application:

```json
{
  "app": {
    "name": "Your App Name",
    "description": "Brief description of what the app does",
    "baseUrl": "https://your-app.com",
    "loginUrl": "/login",
    "version": "1.0"
  }
}
```

| Field | Description | Example |
|-------|-------------|---------|
| `name` | Application name | "HR Management System" |
| `description` | What the app does | "Employee management with leave requests" |
| `baseUrl` | Root URL (no trailing slash) | "https://hr.company.com" |
| `loginUrl` | Login page path | "/login" or "/auth/signin" |
| `version` | App version being documented | "2.0" |

---

## 2. Test Accounts (Optional)

Document test accounts for different roles:

```json
{
  "testAccounts": {
    "admin": {
      "email": "admin@example.com",
      "role": "admin",
      "category": "staff"
    },
    "user": {
      "email": "user@example.com",
      "role": "user",
      "category": "customer"
    }
  }
}
```

---

## 3. Features Array

Each feature represents a user workflow to document:

```json
{
  "features": [
    {
      "id": "unique-feature-id",
      "name": "Human Readable Name",
      "description": "What this feature does",
      "url": "/path/to/feature",
      "navigation": "How to navigate here manually",
      "role": "required-role",
      "steps": [ ... ],
      "fields": [ ... ],
      "modals": [ ... ],
      "expectedOutcome": "What should happen when complete"
    }
  ]
}
```

### Feature Fields

| Field | Required | Description |
|-------|----------|-------------|
| `id` | Yes | Unique identifier (kebab-case) |
| `name` | Yes | Display name |
| `description` | Yes | What the feature does |
| `url` | Yes | Starting URL path |
| `navigation` | No | Manual navigation instructions |
| `role` | Yes | Required user role ("public", "admin", etc.) |
| `steps` | Yes | Array of automation steps |
| `fields` | No | Form fields documentation |
| `modals` | No | Modal dialogs documentation |
| `expectedOutcome` | No | Expected result description |

---

## 4. Steps Array

Steps define the automation sequence. Each step has:

```json
{
  "step": 1,
  "action": "navigate",
  "target": "Description of what we're targeting",
  "description": "Human-readable step description",
  "url": "/path",
  "xpath": "//xpath/expression",
  "value": "value to input",
  "timeout": 10000
}
```

### Screenshot Fields

Control screenshot capture per step:

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `screenshot` | boolean | `false` | Set to `true` to capture screenshot after this step |
| `screenshotDescription` | string | - | Description of what the screenshot shows (for documentation) |

**Best Practices:**
- Only capture 3-6 screenshots per feature
- Screenshot key states: initial page, form filled, success/error messages
- Skip intermediate steps: button clicks, field inputs
- Write clear descriptions for documentation

---

### Available Actions

#### `navigate` - Go to a URL
```json
{
  "step": 1,
  "action": "navigate",
  "target": "Login page",
  "url": "/login",
  "description": "Navigate to login page",
  "screenshot": true,
  "screenshotDescription": "Login page with authentication options"
}
```

#### `click` - Click an element
```json
{
  "step": 2,
  "action": "click",
  "target": "Submit button",
  "xpath": "//button[@type='submit']",
  "description": "Click the submit button"
}
```

#### `fill_field` - Fill a single input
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

#### `fill_fields` - Fill multiple fields (uses fields array)
```json
{
  "step": 4,
  "action": "fill_fields",
  "target": "Profile form fields",
  "description": "Fill all profile form fields"
}
```

#### `select` - Select dropdown option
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

#### `upload` - File upload (optional, often skipped)
```json
{
  "step": 6,
  "action": "upload",
  "target": "Document upload",
  "xpath": "//input[@type='file']",
  "description": "Upload supporting document"
}
```

#### `wait` - Wait for element or timeout
```json
{
  "step": 7,
  "action": "wait",
  "target": "Success message",
  "xpath": "//div[contains(@class, 'success')]",
  "timeout": 5000,
  "description": "Wait for success notification",
  "screenshot": true,
  "screenshotDescription": "Success message after form submission"
}
```

#### `scroll` - Scroll to element
```json
{
  "step": 8,
  "action": "scroll",
  "target": "Comments section",
  "xpath": "//div[@id='comments']",
  "description": "Scroll to comments section"
}
```

---

## 5. Fields Array (Optional)

Document form fields for reference and `fill_fields` action:

```json
{
  "fields": [
    {
      "name": "email",
      "label": "Email Address",
      "xpath": "//input[@name='email']",
      "type": "email",
      "required": true,
      "tab": "Contact Info"
    },
    {
      "name": "country",
      "label": "Country",
      "xpath": "//select[@name='country']",
      "type": "select",
      "required": true,
      "options": ["Indonesia", "Malaysia", "Singapore"]
    }
  ]
}
```

### Field Types
- `text` - Text input
- `textarea` - Multi-line text
- `email` - Email input
- `tel` - Phone number
- `number` - Numeric input
- `date` - Date picker
- `select` - Dropdown
- `file` - File upload

---

## 6. Modals Array (Optional)

Document modal dialogs:

```json
{
  "modals": [
    {
      "name": "Confirm Delete Modal",
      "trigger": "Click delete button",
      "xpath": "//div[@role='dialog'][contains(., 'Confirm')]",
      "fields": ["confirmCheckbox"]
    }
  ]
}
```

---

## XPath Tips

### Common XPath Patterns

```xpath
# By element type and attribute
//button[@type='submit']
//input[@name='email']
//select[@id='country']

# By text content
//button[contains(text(), 'Submit')]
//h1[contains(., 'Dashboard')]

# By class
//div[contains(@class, 'modal')]
//button[contains(@class, 'btn-primary')]

# By role
//button[@role='tab']
//div[@role='dialog']

# First/specific element
(//div[contains(@class, 'card')])[1]
(//button[contains(., 'Edit')])[2]

# Combining conditions
//button[@type='submit' and contains(., 'Save')]
//input[@name='email' or @name='username']
```

### Finding XPaths in Browser

1. Open DevTools (F12)
2. Right-click element → Inspect
3. Right-click in Elements panel → Copy → Copy XPath
4. Or write custom XPath based on attributes

---

## Complete Example

```json
{
  "app": {
    "name": "Task Manager",
    "description": "Simple task management application",
    "baseUrl": "https://tasks.example.com",
    "loginUrl": "/login",
    "version": "1.0"
  },
  "testAccounts": {
    "user": {
      "email": "demo@example.com",
      "role": "user",
      "category": "standard"
    }
  },
  "features": [
    {
      "id": "login",
      "name": "Login",
      "description": "Login to the application",
      "url": "/login",
      "navigation": "Direct URL access",
      "role": "public",
      "steps": [
        {
          "step": 1,
          "action": "navigate",
          "target": "Login page",
          "url": "/login",
          "description": "Navigate to login page"
        },
        {
          "step": 2,
          "action": "fill_field",
          "target": "Email input",
          "xpath": "//input[@name='email']",
          "value": "demo@example.com",
          "description": "Enter email"
        },
        {
          "step": 3,
          "action": "fill_field",
          "target": "Password input",
          "xpath": "//input[@name='password']",
          "value": "password123",
          "description": "Enter password"
        },
        {
          "step": 4,
          "action": "click",
          "target": "Login button",
          "xpath": "//button[@type='submit']",
          "description": "Click login button"
        },
        {
          "step": 5,
          "action": "wait",
          "target": "Dashboard",
          "xpath": "//h1[contains(., 'Dashboard')]",
          "timeout": 10000,
          "description": "Wait for dashboard to load"
        }
      ],
      "fields": [],
      "modals": [],
      "expectedOutcome": "Redirected to dashboard"
    },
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
          "description": "Navigate to tasks list"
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
          "description": "Wait for modal to open"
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
          "description": "Select priority level"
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
          "description": "Wait for success message"
        }
      ],
      "fields": [
        {
          "name": "title",
          "label": "Task Title",
          "xpath": "//input[@name='title']",
          "type": "text",
          "required": true
        },
        {
          "name": "description",
          "label": "Description",
          "xpath": "//textarea[@name='description']",
          "type": "textarea",
          "required": false
        },
        {
          "name": "priority",
          "label": "Priority",
          "xpath": "//select[@name='priority']",
          "type": "select",
          "required": true,
          "options": ["low", "medium", "high"]
        }
      ],
      "modals": [
        {
          "name": "New Task Modal",
          "trigger": "Click New Task button",
          "xpath": "//div[@role='dialog'][contains(., 'New Task')]"
        }
      ],
      "expectedOutcome": "Task created and appears in task list"
    }
  ]
}
```

---

## Best Practices

1. **Use unique, descriptive IDs** - `create-task` not `feature1`
2. **Order steps logically** - Follow actual user flow
3. **Include wait steps** - After navigation and form submissions
4. **Use robust XPaths** - Prefer `@name`, `@id`, `@role` over classes
5. **Document all form fields** - Even if not all are automated
6. **Group features by role** - Makes it easier to run role-specific tests
7. **Test XPaths in browser** - Verify they work before adding to JSON
8. **Add timeouts for slow actions** - Network requests, animations

---

## Validation Checklist

Before running automation:

- [ ] All `baseUrl` paths are correct
- [ ] All XPaths are valid and unique
- [ ] Step numbers are sequential (1, 2, 3...)
- [ ] Required fields have `required: true`
- [ ] Login feature is first if auth is needed
- [ ] Timeouts are reasonable (default: 10000ms)
