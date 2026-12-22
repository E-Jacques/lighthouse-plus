# Lighthouse plus

Thanks to an intuitive and easy-to-use CLI tool, Lighthouse plus allows you to easily check for accessibility, performance and seo issues inside your app - no matter how complex it is.

## Installation

Node.js 22.19 or later and Chrome are required. Simply install using your node package manager of choice:

```bash
npm install -g lighthouse-plus
```

## How to start ?

Create a `lighthouse.yaml` file at the root of your application. This file will hold most of the configuration and specification to run the desired analysis. Here is a template :

```yaml
check_for:
  - performance
  - accessibility
  - seo
before_all:
  at: https://example.org/login
  act:
    - on: "#username"
      do: "type"
      value: "user123"
    - on: "#password"
      do: "type"
      value: "passwd"
    - on: "#submit"
      do: "click"
analysis:
  dashboard-page:
    at: "https://example.org/dashboard"
    setup:
      - on: "#active-all"
        do: "click"
```

The example above will log a user on the `https://example.org/login` page using the `user123/passwd` credentials. It will then go to `https://example.org/dashboard`, click on the element associated with the `#active-all` selector and run a performance, an accessibility and a seo analysis.

Then run `lighthouse-plus`. There is one HTML report per analysis in the output directory. If a page fails (e.g. it is unreachable or answers with a 4xx/5xx status), the others are still analysed and the command exits with code `1`.

> Log in using `before_all` rather than `before_each`: the session is kept between analyses, and many applications redirect logged-in users away from their login page.

> When an analysis has a `setup`, its report has two parts: the performance of the page load, measured before the setup, and an audit of the page as the setup left it. The first one is skipped if `performance` isn't checked.

## API Reference

### CLI Parameters

| Argument       | Alias | Details                                                                                                       | Value type | Default                  |
| -------------- | ----- | ------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------ |
| `headless`     |       | Start the browser without a visible window. Use `--no-headless` or `--headless false` to see it.               | `boolean`  | `true`                   |
| `output`       | `o`   | The target output directory                                                                                   | `string`   | `lighthouse`             |
| `chromium-bin` | `c`   | A reference to the chrome executable to use to execute Lighthouse.                                            | `string`   | `CHROME_BIN` environment variable, then the installed Chrome |
| `config-file`  | `f`   | The path to the configuration file                                                                            | `string`   | `lighthouse.yaml`        |

### Lighthouse plus configuration file format

| Property      | Details                                                         | Value type                                             | Required | Default |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------ | -------- | ------- |
| `check_for`   | The list of the analysis type to run.                           | `performance`\|`accessibility`\|`seo`\|`best-practices` | No       | All     |
| `before_all`  | The process to execute at the very start of the process         | [`LifecycleHooks`](#lifecycle-hooks-reference)         | No       |         |
| `before_each` | The process to execute before each analysis                     | [`LifecycleHooks`](#lifecycle-hooks-reference)         | No       |         |
| `after_all`   | The process to execute at the very end of the process           | [`LifecycleHooks`](#lifecycle-hooks-reference)         | No       |         |
| `after_each`  | The process to execute after each analysis                      | [`LifecycleHooks`](#lifecycle-hooks-reference)         | No       |         |
| `analysis`    | The analysis configuration with the list of elements to analyse | `Map<String,`[`Analysis`](#analysis-reference)`>`      | Yes      |         |

#### Lifecycle hooks reference

| Property | Details                                                                                          | Value type                        | Required | Default |
| -------- | ------------------------------------------------------------------------------------------------ | --------------------------------- | -------- | ------- |
| `at`     | The URL from where to execute the different actions. If same as current URL, the page may reload | `string`                          | No       | Current page |         |
| `act`    | A list of action that needs to be performed.                                                     | [`Action`](#action-reference)`[]` | Yes      |         |

#### Analysis reference

| Property    | Details                                                                                          | Value type                        | Required | Default |
| ----------- | ------------------------------------------------------------------------------------------------ | --------------------------------- | -------- | ------- |
| `at`        | The URL from where to execute the different actions. If same as current URL, the page may reload | `string`                          | Yes      |         |
| `setup`     | Extras actions to perform before auditing the page                                                | [`Action`](#action-reference)`[]` | No       |         |
| `tearsdown` | Extras actions to perform before executing the next analysis                                     | [`Action`](#action-reference)`[]` | No       |         |

#### Action reference

| Property | Details                                                                          | Value type        | Required | Default |
| -------- | -------------------------------------------------------------------------------- | ----------------- | -------- | ------- |
| `on`     | The selector associated with the target element                                  | `string`          | Yes      |         |
| `do`     | The action to perform                                                            | `click` \| `type` | Yes      |         |
| `value`  | The value to enter when using the `type` action. Ignore for the `click` actions. | `string`          | No       | `''`    |

Unknown properties are rejected, so that a typo doesn't go unnoticed.

## Development

`npm test` builds the project, then runs the actual CLI against a local website. It requires Chrome, either installed or referenced by the `CHROME_BIN` environment variable. The tests also run on each push, and before `npm publish`.
