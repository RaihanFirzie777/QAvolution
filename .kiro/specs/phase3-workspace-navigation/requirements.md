# Requirements Document

## Introduction

Phase 3 of QAvolution replaces the Phase 2 Dashboard tabs (Akun / Produk / Scenario / Log Automation) with the main menu ("menu utama"). The main menu has four top-level sections:

```
├── 📊 Dashboard
│    ├── Pilihan Produk (BRImo / Qita by BRI)
│    └── Quick History & Ringkasan Sprint
├── 📁 Workspace Aktif: [BRImo / Qita by BRI]
│    ├── 1. Requirement Analyzer
│    ├── 2. Test Case Studio
│    └── 3. Evidence & Reporting
├── 🕒 Global History & Archives
└── 👤 Profil & Akun (PN: 00123456 - John Doe)
```

The PN and name in the tree are examples only. The Profil & Akun section shows the data of the logged-in user from the real BRIAM session.

The app is built with Expo SDK 58, React Native 0.88, React 19 and TypeScript, targets Android and iOS, and runs in Expo Go 58 without custom native modules. App root: `c:\Project_Hackathon_Kiro\QAvolution`.

Phase 3 works on local data only. Requirements, test cases, evidence, activities, archive state and the active product live in a local data store backed by AsyncStorage (`@react-native-async-storage/async-storage`, which Expo Go supports). The store is seeded with sample data on first run. AI analysis, Jira/Confluence synchronization and real test automation are out of scope.

### Decisions

The user confirmed the following:

1. Top-level navigation uses four bottom tabs (Dashboard, Workspace, History, Profil) that replace all Phase 2 tabs, including Scenario and Log Automation. The Phase 2 open-app behavior stays reachable as a "Buka aplikasi" action per product in the Dashboard product picker.
2. The Dashboard product picker sets the active product, and the active product is persisted.
3. A sprint spans 14 Working_Days (Monday to Friday, excluding office holidays), so the calendar length of a sprint varies. Office holidays come from the list `OFFICE_HOLIDAYS` in `src/config.ts`. The current sprint is the 14 Working_Days ending today, or ending at the latest Working_Day before today when today is no Working_Day.
4. The Workspace shows the active product in its header and contains the three modules. Switching the product switches the workspace.
5. Module depth is minimal: listing, a simple analysis summary, test case creation and evidence recording, all on local data.
6. History, Quick History and sprint counts are derived from the same local data store.
7. The user name in Profil & Akun is fetched from the BRIAM (ForgeRock OpenAM) user profile with the session token. Only the PN is shown when the request fails or times out.
8. Phase 1 login behavior and the files `LoginScreen.tsx`, `briam.ts`, `storage.ts` and `theme.ts` stay unchanged.

### Open Questions

1. **Holiday list content**: The user must supply the actual office holiday dates for `OFFICE_HOLIDAYS`. Phase 3 ships a placeholder list that the user maintains.
2. **Name attribute**: The exact BRIAM user attribute that holds the display name (`cn`, `displayName` or `givenName` + `sn`) must be confirmed on the first real call to the BRIAM user endpoint.

### Deferred

- **Qita by BRI package id**: The confirmed Android package id and iOS URL scheme for Qita by BRI are deferred to a later phase. Qita by BRI stays listed in the Product_Picker, and its "Buka aplikasi" action shows the existing Open_App_Service message "Tautan toko untuk Qita by BRI belum tersedia.".

## Glossary

- **QAvolution_App**: The QAvolution mobile application at `c:\Project_Hackathon_Kiro\QAvolution`.
- **Main_Menu**: The screen shown after successful login that contains the Bottom_Tab_Bar and the content of the selected tab. Replaces the Phase 2 DashboardScreen tab set.
- **Bottom_Tab_Bar**: The bottom navigation component of the Main_Menu with the tabs Dashboard, Workspace, History and Profil.
- **Dashboard_Tab**: The Main_Menu tab containing the Product_Picker, Quick_History and Sprint_Summary.
- **Workspace_Tab**: The Main_Menu tab showing the Workspace for the Active_Product.
- **History_Tab**: The Main_Menu tab showing Global_History.
- **Profil_Tab**: The Main_Menu tab showing the account information of the logged-in user.
- **Product**: One of the entries of `PRODUCT_APPS` in `src/config.ts` (BRImo, Qita by BRI).
- **Active_Product**: The Product currently selected by the user, which scopes the Workspace, Quick_History and Sprint_Summary.
- **Product_Picker**: The Dashboard_Tab section listing all Products, allowing selection of the Active_Product and offering the "Buka aplikasi" action per Product.
- **Open_App_Service**: The existing `openProductApp` function in `src/services/openApp.ts` that opens a Product app or its store page.
- **Workspace**: The Workspace_Tab content for the Active_Product, consisting of the Requirement_Analyzer, Test_Case_Studio and Evidence_Reporting modules.
- **Requirement**: A requirement or user story belonging to one Product, with an identifier, title, description, status and priority.
- **Test_Case**: A test case belonging to one Product and linked to one Requirement, with an identifier, title, steps, expected result and creation timestamp.
- **Evidence**: A test execution record linked to one Test_Case, with a result status (Pass, Fail or Blocked), a note and a timestamp.
- **Activity**: A record of a user or seed action (requirement added, test case created, evidence recorded) with a Product, type, description, timestamp and archived flag.
- **Requirement_Analyzer**: The Workspace module that lists Requirements of the Active_Product and shows the Analysis_Summary.
- **Analysis_Summary**: The Requirement_Analyzer section with the count of Requirements per status, the count of Requirements per priority and the list of Requirements without any linked Test_Case.
- **Test_Case_Studio**: The Workspace module that lists Test_Cases of the Active_Product and creates new Test_Cases.
- **Evidence_Reporting**: The Workspace module that lists Evidence per Test_Case, records new Evidence and shows the Summary_Report.
- **Summary_Report**: The Evidence_Reporting section with the counts of Pass, Fail and Blocked Evidence for the Active_Product.
- **Quick_History**: The Dashboard_Tab section showing the latest 5 non-archived Activities of the Active_Product.
- **Office_Holiday_List**: The exported constant `OFFICE_HOLIDAYS` in `src/config.ts`, a list of office holiday dates in the format `YYYY-MM-DD` in device local time, seeded with a placeholder list that the user maintains.
- **Working_Day**: A calendar date in device local time that falls on Monday to Friday and is not contained in the Office_Holiday_List.
- **Sprint_Calculator**: The module that computes the Sprint_Window from the current date and the Office_Holiday_List.
- **Sprint_End_Date**: The current date when the current date is a Working_Day; otherwise the latest Working_Day before the current date.
- **Sprint_Window**: The set of the 14 consecutive Working_Days ending at the Sprint_End_Date. The window starts at 00:00:00 local time of its first Working_Day (the Sprint_Start_Date) and ends at 23:59:59.999 local time of the Sprint_End_Date. A timestamp lies inside the Sprint_Window when it falls between the start and end inclusive.
- **Sprint_Start_Date**: The earliest Working_Day in the Sprint_Window.
- **Sprint_Summary**: The Dashboard_Tab section showing, for the Active_Product, the counts of Requirements, Test_Cases, Pass Evidence and Fail Evidence with a timestamp inside the Sprint_Window.
- **Global_History**: The History_Tab list of all Activities of all Products, ordered newest first, with an Aktif / Arsip filter.
- **Local_Data_Store**: The module that reads and writes Requirements, Test_Cases, Evidence, Activities, archive state and the Active_Product in AsyncStorage.
- **Seed_Data**: The sample Requirements, Test_Cases, Evidence and Activities written to the Local_Data_Store on first run.
- **Session**: The object `{personalNumber, tokenId, loginAt}` stored in expo-secure-store by `src/services/storage.ts`.
- **BRIAM_BASE_URL**: The existing constant in `src/config.ts` with the BRIAM (ForgeRock OpenAM) base URL `https://am.bri.co.id/openam`.
- **Session_Cookie_Header**: The HTTP header `iPlanetDirectoryPro: <tokenId>`, where `iPlanetDirectoryPro` is the session cookie name confirmed by BRIAM `/json/serverinfo/*`.
- **Profile_Service**: The module that requests the user display name from the BRIAM (ForgeRock OpenAM) REST user endpoints with the Session token.
- **Display_Name**: The user name derived by the Profile_Service from the BRIAM user record: the first non-empty value of `cn`, `displayName`, or `givenName` and `sn` joined by a space, where each attribute value may be a string or an array whose first element is used.
- **Theme**: The color and style definitions in `src/theme.ts` (dark blue gradient, cyan accent).

## Requirements

### Requirement 1: Main Menu Navigation

**User Story:** As a QA engineer, I want a main menu with four sections, so that I can reach the Dashboard, my Workspace, the history and my profile from one place.

#### Acceptance Criteria

1. WHEN login succeeds, THE QAvolution_App SHALL display the Main_Menu with the Dashboard_Tab selected.
2. THE Bottom_Tab_Bar SHALL display the tabs "Dashboard", "Workspace", "History" and "Profil" in this order.
3. WHEN the user taps a tab in the Bottom_Tab_Bar, THE Main_Menu SHALL display the content of the tapped tab and mark the tapped tab as selected.
4. THE Bottom_Tab_Bar SHALL mark exactly one tab as selected at any time.
5. THE Main_Menu SHALL replace the Phase 2 tabs Akun, Produk, Scenario and Log Automation.
6. THE Main_Menu SHALL use the colors and styles defined in the Theme.
7. THE Main_Menu SHALL display all user interface text in Indonesian, except product names and module names defined in the menu tree.

### Requirement 2: Product Picker and Active Product

**User Story:** As a QA engineer, I want to choose the product I am working on, so that the workspace and summaries show data for that product.

#### Acceptance Criteria

1. THE Product_Picker SHALL list every Product in `PRODUCT_APPS` with the Product name, including Qita by BRI.
2. WHEN the user selects a Product in the Product_Picker, THE QAvolution_App SHALL set the selected Product as the Active_Product.
3. THE Product_Picker SHALL mark the Active_Product as selected.
4. WHEN the Active_Product changes, THE Local_Data_Store SHALL persist the identifier of the Active_Product.
5. WHEN the QAvolution_App starts with a persisted Active_Product identifier that matches a Product in `PRODUCT_APPS`, THE QAvolution_App SHALL restore that Product as the Active_Product.
6. IF the persisted Active_Product identifier matches no Product in `PRODUCT_APPS`, THEN THE QAvolution_App SHALL treat the Active_Product as not selected.
7. WHEN the user taps "Buka aplikasi" on a Product in the Product_Picker, THE Product_Picker SHALL call the Open_App_Service for that Product.
8. IF the Open_App_Service reports a failure, THEN THE Product_Picker SHALL display the failure message returned by the Open_App_Service.
9. WHEN the user taps "Buka aplikasi" on Qita by BRI while Qita by BRI has no package id and no store URL configured, THE Product_Picker SHALL display the message "Tautan toko untuk Qita by BRI belum tersedia.".

### Requirement 3: Quick History

**User Story:** As a QA engineer, I want to see my latest activities on the Dashboard, so that I can resume work quickly.

#### Acceptance Criteria

1. WHILE an Active_Product is selected, THE Quick_History SHALL display at most 5 non-archived Activities of the Active_Product, ordered by timestamp newest first.
2. THE Quick_History SHALL display the type, description and formatted timestamp of each displayed Activity.
3. FOR ALL sets of Activities, the Activities displayed by the Quick_History SHALL equal the first 5 entries of the Global_History "Aktif" filter restricted to the Active_Product (consistency property).
4. WHILE an Active_Product is selected and the Active_Product has no non-archived Activities, THE Quick_History SHALL display the message "Belum ada aktivitas".
5. WHILE no Active_Product is selected, THE Dashboard_Tab SHALL display a prompt to choose a Product in the Product_Picker in place of the Quick_History and Sprint_Summary.

### Requirement 4: Sprint Summary

**User Story:** As a QA lead, I want a summary of the current sprint of 14 working days for the active product, so that I can see progress at a glance while office holidays are taken into account.

#### Acceptance Criteria

1. WHILE an Active_Product is selected, THE Sprint_Summary SHALL display the count of Requirements, the count of Test_Cases, the count of Pass Evidence and the count of Fail Evidence of the Active_Product whose timestamp lies inside the Sprint_Window.
2. THE Sprint_Summary SHALL display the Sprint_Start_Date and the Sprint_End_Date in Indonesian date format.
3. FOR ALL sets of Requirements, Test_Cases and Evidence, each Sprint_Summary count SHALL equal the number of records of the matching type and Active_Product whose timestamp lies inside the Sprint_Window (model-based property).
4. FOR ALL sets of records, adding a record of another Product SHALL leave every Sprint_Summary count of the Active_Product unchanged (metamorphic property).
5. WHEN a Test_Case or Evidence of the Active_Product is created, THE Sprint_Summary SHALL display the updated counts the next time the Dashboard_Tab is displayed.
6. WHEN the current date is a Working_Day, THE Sprint_Calculator SHALL set the Sprint_End_Date to the current date.
7. WHEN the current date is a Saturday, a Sunday or a date in the Office_Holiday_List, THE Sprint_Calculator SHALL set the Sprint_End_Date to the latest Working_Day before the current date.
8. FOR ALL current dates and Office_Holiday_Lists, the Sprint_Window SHALL contain exactly 14 Working_Days (invariant).
9. FOR ALL current dates and Office_Holiday_Lists, every date counted as a Working_Day in the Sprint_Window SHALL fall on Monday to Friday and be absent from the Office_Holiday_List (invariant).
10. FOR ALL current dates and Office_Holiday_Lists, adding a Working_Day that lies inside the Sprint_Window and before the Sprint_End_Date to the Office_Holiday_List SHALL move the Sprint_Start_Date to the latest Working_Day before the previous Sprint_Start_Date and leave the Sprint_End_Date unchanged (metamorphic property).
11. FOR ALL current dates and Office_Holiday_Lists, adding a date outside the range from the Sprint_Start_Date to the Sprint_End_Date to the Office_Holiday_List SHALL leave the Sprint_Window unchanged (metamorphic property).
12. IF an entry of the Office_Holiday_List does not match the format `YYYY-MM-DD` or is no valid calendar date, THEN THE Sprint_Calculator SHALL ignore that entry and use the remaining entries.

### Requirement 5: Active Workspace

**User Story:** As a QA engineer, I want a workspace for the selected product with three modules, so that I can analyze requirements, write test cases and record evidence.

#### Acceptance Criteria

1. WHILE an Active_Product is selected, THE Workspace_Tab SHALL display the header "Workspace Aktif: <Active_Product name>".
2. WHILE an Active_Product is selected, THE Workspace_Tab SHALL list the modules "1. Requirement Analyzer", "2. Test Case Studio" and "3. Evidence & Reporting" in this order.
3. WHEN the user taps a module in the Workspace_Tab, THE Workspace_Tab SHALL display the tapped module.
4. WHILE a module is displayed, THE Workspace_Tab SHALL display a back action that returns to the module list.
5. WHILE no Active_Product is selected, THE Workspace_Tab SHALL display the message "Pilih produk di Dashboard terlebih dahulu" and an action that opens the Dashboard_Tab.
6. WHEN the Active_Product changes, THE Workspace SHALL display only data of the new Active_Product.
7. FOR ALL sets of records, every Requirement, Test_Case and Evidence displayed in the Workspace SHALL belong to the Active_Product (invariant).

### Requirement 6: Requirement Analyzer

**User Story:** As a QA engineer, I want to see the requirements of the product and a simple analysis, so that I can find requirements that still lack test coverage.

#### Acceptance Criteria

1. THE Requirement_Analyzer SHALL list every Requirement of the Active_Product with the identifier, title, status and priority.
2. THE Analysis_Summary SHALL display the count of Requirements of the Active_Product per status.
3. THE Analysis_Summary SHALL display the count of Requirements of the Active_Product per priority.
4. THE Analysis_Summary SHALL list every Requirement of the Active_Product that has no linked Test_Case.
5. FOR ALL sets of Requirements, the sum of the per-status counts SHALL equal the total count of Requirements of the Active_Product, and the sum of the per-priority counts SHALL equal the same total (invariant).
6. FOR ALL sets of Requirements and Test_Cases, a Requirement SHALL appear in the list of Requirements without Test_Cases exactly when no Test_Case references the identifier of that Requirement (model-based property).
7. WHEN the user taps a Requirement, THE Requirement_Analyzer SHALL display the description and the linked Test_Cases of that Requirement.
8. WHILE the Active_Product has no Requirements, THE Requirement_Analyzer SHALL display the message "Belum ada requirement".

### Requirement 7: Test Case Studio

**User Story:** As a QA engineer, I want to list and create test cases linked to requirements, so that every requirement gets test coverage.

#### Acceptance Criteria

1. THE Test_Case_Studio SHALL list every Test_Case of the Active_Product with the identifier, title and identifier of the linked Requirement.
2. WHEN the user opens the create form, THE Test_Case_Studio SHALL display input fields for the linked Requirement, title, steps and expected result.
3. THE Test_Case_Studio SHALL offer only Requirements of the Active_Product as the linked Requirement.
4. WHEN the user submits the create form with a linked Requirement, a non-blank title, at least one non-blank step and a non-blank expected result, THE Test_Case_Studio SHALL create a Test_Case for the Active_Product with a unique identifier and the current timestamp.
5. IF the user submits the create form with a missing linked Requirement, a blank title, no non-blank step or a blank expected result, THEN THE Test_Case_Studio SHALL keep the form open and display an Indonesian validation message for each invalid field.
6. WHEN a Test_Case is created, THE Local_Data_Store SHALL record an Activity of type "Test case dibuat" for the Active_Product.
7. FOR ALL valid create form inputs, creating a Test_Case and then reading the Test_Cases of the Active_Product SHALL return a Test_Case with the submitted title, steps, expected result and linked Requirement (round-trip property).
8. FOR ALL sets of Test_Cases, creating a Test_Case SHALL increase the count of Test_Cases of the Active_Product by exactly 1 and leave the Test_Cases of other Products unchanged (metamorphic property).
9. WHILE the Active_Product has no Test_Cases, THE Test_Case_Studio SHALL display the message "Belum ada test case".

### Requirement 8: Evidence & Reporting

**User Story:** As a QA engineer, I want to record test results and see a summary report, so that I can report the testing status of the product.

#### Acceptance Criteria

1. THE Evidence_Reporting SHALL list the Evidence of each Test_Case of the Active_Product with the result status, note and formatted timestamp.
2. WHEN the user records Evidence for a Test_Case with a result status of Pass, Fail or Blocked, THE Evidence_Reporting SHALL create an Evidence linked to that Test_Case with the selected status, the entered note and the current timestamp.
3. IF the user submits Evidence without a result status, THEN THE Evidence_Reporting SHALL keep the form open and display the message "Pilih status hasil".
4. WHEN Evidence is created, THE Local_Data_Store SHALL record an Activity of type "Evidence dicatat" for the Active_Product.
5. THE Summary_Report SHALL display the count of Pass, Fail and Blocked Evidence of the Active_Product.
6. FOR ALL sets of Evidence, the sum of the Pass, Fail and Blocked counts in the Summary_Report SHALL equal the total count of Evidence of the Active_Product (invariant).
7. FOR ALL valid Evidence inputs, recording Evidence and then reading the Evidence of the Test_Case SHALL return an Evidence with the submitted status and note (round-trip property).
8. WHILE the Active_Product has no Test_Cases, THE Evidence_Reporting SHALL display the message "Buat test case terlebih dahulu di Test Case Studio".

### Requirement 9: Global History & Archives

**User Story:** As a QA engineer, I want to see all activities across products and archive old ones, so that I can keep the history tidy without losing records.

#### Acceptance Criteria

1. THE Global_History SHALL display the filter options "Aktif" and "Arsip" with "Aktif" selected when the History_Tab opens.
2. WHILE the "Aktif" filter is selected, THE Global_History SHALL list all non-archived Activities of all Products, ordered by timestamp newest first.
3. WHILE the "Arsip" filter is selected, THE Global_History SHALL list all archived Activities of all Products, ordered by timestamp newest first.
4. THE Global_History SHALL display the Product name, type, description and formatted timestamp of each listed Activity.
5. WHEN the user archives an Activity, THE Local_Data_Store SHALL set the archived flag of that Activity to true.
6. WHEN the user restores an archived Activity, THE Local_Data_Store SHALL set the archived flag of that Activity to false.
7. FOR ALL Activities, archiving and then restoring an Activity SHALL return the Activity to the state before archiving (round-trip property).
8. FOR ALL Activities, archiving an already archived Activity SHALL produce the same state as archiving the Activity once (idempotence property).
9. FOR ALL sets of Activities, the count of Activities in the "Aktif" list plus the count in the "Arsip" list SHALL equal the total count of Activities (invariant).
10. WHILE the selected filter has no Activities, THE Global_History SHALL display the message "Tidak ada aktivitas".

### Requirement 10: Profil & Akun

**User Story:** As a logged-in user, I want to see my account information with my BRIAM name and log out, so that I know which account is active.

#### Acceptance Criteria

1. WHEN the Profile_Service returns a Display_Name, THE Profil_Tab SHALL display "PN: <personalNumber> - <Display_Name>" using the personalNumber of the Session.
2. IF the Profile_Service returns no Display_Name, fails or times out, THEN THE Profil_Tab SHALL display "PN: <personalNumber>" using the personalNumber of the Session.
3. THE Profil_Tab SHALL display the login time from the loginAt value of the Session, formatted in Indonesian date and time format.
4. WHEN the user taps "Keluar", THE QAvolution_App SHALL clear the Session and display the LoginScreen.
5. IF the BRIAM requests of the Profile_Service do not complete within 10 seconds in total, THEN THE Profile_Service SHALL abort the pending request and report no Display_Name.
6. WHEN the Profil_Tab requests the user name, THE Profile_Service SHALL send `POST {BRIAM_BASE_URL}/json/realms/root/users?_action=idFromSession` with the Session_Cookie_Header to obtain the user id.
7. WHEN the idFromSession request returns a user id, THE Profile_Service SHALL send `GET {BRIAM_BASE_URL}/json/realms/root/users/{id}` with the Session_Cookie_Header, with the user id URL-encoded in the path.
8. WHEN the user record request returns a user record, THE Profile_Service SHALL return the Display_Name derived from the `cn`, `displayName`, `givenName` and `sn` attributes in this order of preference.
9. FOR ALL user records whose name attributes are strings, arrays of strings, empty or absent, the Profile_Service SHALL return the first non-empty value of `cn`, `displayName`, or `givenName` and `sn` joined by a space, and SHALL report no Display_Name when all of these are empty or absent (model-based property).
10. IF the idFromSession request or the user record request returns a non-2xx status, a network error or a response without the expected fields, THEN THE Profile_Service SHALL report no Display_Name.
11. THE Profile_Service SHALL keep the Session tokenId out of logs, error messages, AsyncStorage and any other persisted storage.

### Requirement 11: Local Data Store and Persistence

**User Story:** As a QA engineer, I want my test cases, evidence and settings kept after restarting the app, so that I do not lose my work.

#### Acceptance Criteria

1. WHEN the QAvolution_App starts and the Local_Data_Store contains no data, THE Local_Data_Store SHALL write the Seed_Data with at least one Requirement, Test_Case, Evidence and Activity for each Product.
2. WHEN the QAvolution_App starts and the Local_Data_Store already contains data, THE Local_Data_Store SHALL keep the existing data and skip the Seed_Data.
3. WHEN a Test_Case, Evidence, archived flag or Active_Product changes, THE Local_Data_Store SHALL write the change to AsyncStorage.
4. FOR ALL valid store states, serializing the state to AsyncStorage and then deserializing the stored value SHALL produce an equivalent state (round-trip property).
5. IF the stored value in AsyncStorage cannot be parsed or fails validation, THEN THE Local_Data_Store SHALL replace the stored value with the Seed_Data and continue operation.
6. IF writing to AsyncStorage fails, THEN THE QAvolution_App SHALL display an Indonesian error message stating that the data could not be saved.
7. THE Quick_History, Sprint_Summary, Global_History and Workspace modules SHALL read all records from the Local_Data_Store.

### Requirement 12: Compatibility and Preservation

**User Story:** As a developer, I want Phase 3 to keep Phase 1 behavior and run in Expo Go 58, so that the working login and the demo setup stay intact.

#### Acceptance Criteria

1. THE QAvolution_App SHALL keep the files `src/screens/LoginScreen.tsx`, `src/services/briam.ts`, `src/services/storage.ts` and `src/theme.ts` byte-identical to the Phase 2 versions.
2. THE QAvolution_App SHALL run in Expo Go 58 using only modules supported by Expo Go 58.
3. THE QAvolution_App SHALL pass the existing preservation test that hashes `LoginScreen.tsx`, `briam.ts`, `storage.ts` and `theme.ts`.
4. THE QAvolution_App SHALL keep the Open_App_Service behavior of Phase 2 for opening a Product app or the Product store page.
5. THE QAvolution_App SHALL keep the existing constants of `src/config.ts` unchanged and add the Office_Holiday_List as a new export.
