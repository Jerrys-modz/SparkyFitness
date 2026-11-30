# Meals & Meal Categories

This section provides an overview of meal-related features in SparkyFitness.

---

## Suggested Meal Category Times

SparkyFitness dynamically suggests the appropriate meal category (e.g., Breakfast, Lunch, Dinner, Snacks, or custom categories) when you log food based on your current time of day.

### How Suggested Times Work

Each meal category can have a **Default Time** assigned to it:

- When you log food, the app finds the meal category whose `default_time` is the **latest time that is less than or equal to your current time** ($\le \text{now}$).
- Each meal category's default time defines the start of its window until the next scheduled meal.
- For example, if **Snacks** is set to `5:00 PM` (`17:00`) and **Dinner** is set to `7:00 PM` (`19:00`):
  - Logging food between `5:00 PM` and `6:59 PM` will automatically suggest **Snacks**.
  - Logging food at or after `7:00 PM` will automatically suggest **Dinner**.

### Customizing Default Times

You can customize the target start time for any meal category on both Web and Mobile:

- **Web**: Go to **Settings → Meal Categories** and edit the **Default Time** (`HH:MM`) for any category.
- **Mobile**: Go to **Settings → Food Settings → Suggested Meal Times** and adjust the target times (`HH:MM`).

### Deleting a Custom Meal Category

Custom meal categories can be deleted from **Settings → Meal Categories** on Web. System defaults (Breakfast, Lunch, Dinner, Snacks) cannot be deleted, only hidden.

If the category has never been used, it is removed immediately. If anything still references it, a dialog shows exactly what is affected — diary entries, logged meals, planned items, and meal plan template items — and offers two choices:

- **Move items and delete** — everything is reassigned to another meal category you pick. Nutrition values, dates, and times are preserved; only the category label changes, so daily totals stay the same. This is the recommended option.
- **Delete everything** — permanently removes those records along with their logged nutrition. This cannot be undone.

If someone you share your diary with has entries in that category, the delete is refused until those are cleared, since they are not yours to remove.

::: info
Prefer hiding a category (the eye icon) if you only want it out of your diary. Hiding keeps all history intact.
:::
---

## Custom Meals

Custom meals can be created and consist of previously added foods. That way, you can group foods together and don't have to add them one by one. An example of how this might look like is provided below:

Meal Management:
![image](https://github.com/user-attachments/assets/4d7cb5e2-d188-4915-b8d5-0f17bf1dad88)

Adding a meal:
![image](https://github.com/user-attachments/assets/827cc881-5472-461f-94e4-3f86023b58c1)

### Keeping a meal as a recipe

Any saved meal can also be a recipe. In the meal editor (web) or the meal form (mobile), the optional **Recipe** section adds:

- **Prep time** and **Cook time** in minutes. The total is shown on the meal.
- **Tags**, such as `dinner` or `vegetarian`. On the web meals library you can filter by tag, and a meal with recipe details shows a **Recipe** badge.
- A **Source link** to the page the recipe came from (it must start with `http://` or `https://`).
- **Steps** in order. Each step can have a section heading (for example **Sauce**) and a timer in minutes. Steps can be moved up and down or removed.

Nutrition still comes from the meal's ingredients, so a recipe can be logged, planned and shared like any other meal. Opening the meal shows the recipe under its ingredients. A meal without any recipe details looks and behaves exactly as before.

The meals library works as a recipe library. Each meal shows its photo, how many servings it makes, its energy and macros per serving and its total time. Filter it with the chips above the list: **Quick (20 min or less)** keeps recipes whose prep plus cook time is 20 minutes or less, **High protein** keeps recipes where protein gives at least 30% of the calories, and your most used tags follow. In the mobile app the library is under **Library → Meals**, or you can turn on the **Recipes tab** in **Settings → Features** to have it in place of the Library tab.

Opening a recipe shows **Cook for** with the number of servings it makes. Use **−** and **+** to see every ingredient amount for a different number of servings, for example to double a recipe or cook a single portion. This only changes the amounts shown while you cook: the saved recipe, its nutrition per serving and what you log stay the same, and **Reset** goes back to the saved yield.

### Cook mode

A recipe with steps has **Start cooking** next to its steps (in the app on the meal's page, on the web when you view the meal). Cook mode shows one step at a time in large type, with **Previous** and **Next**, and keeps the screen on while it is open. A step with a timer, either one you saved with the step or a time written in it ("bake for 20 minutes"), has **Start timer**; several timers can run at once, and each running one shows at the top so you can jump back to its step. When a timer runs out you hear the rest-timer sound; in the app you also get a notification if you have left it. **Ingredients** lists the amounts for the number of servings you choose there, and you can tick each one off as you go. Nothing in cook mode changes the saved recipe.

### Shopping list

**Add ingredients to shopping list** on a saved meal (in the app on the meal's page, on the web when you view the meal) puts its ingredients on your shopping list at the amounts for the servings it makes. You can also type a line yourself, such as `2 l milk` or `bread`; the amount and unit are read from what you type. A line for the same food, or with the same name, in the same unit is added to the one already on the list rather than listed twice, so two recipes that both use onions give one onion line. Lines you have already ticked are left alone.

Open the list from **Library → Shopping list** in the app or **Shopping list** in the web meals library. Tick lines as you shop; ticked lines move to **In the basket**, and **Clear ticked** removes them. **Clear list** empties it. In the app the list stays readable without a connection, showing the copy last loaded. The list is yours alone: it is never shared with family members, and a list holds at most 500 lines.

Recipes imported from Mealie arrive with their steps, prep and cook times, tags and categories, and source link filled in.

### Meal planner

The meal plans area has two tabs. **Planner** plans real days, as far ahead as you like; **Repeating** holds the weekly repeating plans, which work as before.

In the planner you see a week at a time (it starts on the first day of the week from your settings) and can go back or forward a week, or jump to any date on the web. Add a saved meal or a food with its amount to a day's breakfast, lunch, dinner or any of your meal types, or, on the web, a short note such as "Eating out". On the web, **Add to plan** on a saved meal plans it on a day you choose. Each day shows the energy planned against that day's goal.

Planning logs nothing. Choose **Log** on a line, or **Log day**, to add the planned meals and foods to your diary on that day; each line can be logged only once and shows a tick after. Notes are never logged.

- **Copy last week** copies the previous week's lines into the week on screen, as plans again, not logged.
- **Fill from a repeating plan** adds each weekday's meals from one of your repeating plans to the week on screen.
- **Add week to shopping list** adds the ingredients of the week's planned meals, at the amounts planned, and the planned foods to your [shopping list](#shopping-list).

### Importing a recipe from a link, text or a photo

Choose **Import a recipe** in the meals library (web) or **Link, text or photo** on the import card of the recipe library (mobile), then:

- **Web link**: paste the address of a recipe page. Your SparkyFitness server opens the page, so the recipe site sees your server rather than your browser or phone. Most recipe sites publish their recipe as structured data (schema.org), which is read directly. A page without it is read by your AI service, if you have one set up. Addresses on a private network are refused unless you are an administrator or the administrator allows them for food providers.
- **Paste text**: paste the ingredients and steps from anywhere. Your AI service reads them.
- **Photo**: take or choose a photo of a cookbook page or recipe card (up to 10 MB). Your AI service reads it.

In the mobile app, **Add Food** and **Find food** open an **Add ingredient** sheet over the meal editor. Before you type it lists your recent foods; as you type it searches your saved foods. Pick a food, choose one of its saved servings and the amount, and choose **Add to meal**. For a line from an imported recipe the amount is filled in from the line when its unit can be converted (grams to kilograms, teaspoons to tablespoons, or a plain count as that many servings). The barcode button and **Search online sources or create a food** open the full food search. The meal editor shows energy per serving (or for the whole meal, for one serving) and a bar for each macro with its share of the energy, on the web too.

Nothing is saved yet. The meal editor opens with the name, description, servings, steps, times, tags, source link and photo filled in, and an **Ingredients to match** list holding each ingredient line from the recipe. First the ingredient lines are matched to your own saved foods: a line whose name closely fits one of your foods ("2 large eggs" and your food *Egg*), and whose amount fits one of that food's servings, is added to the meal for you, and a line under the list says how many were matched. Check those foods and amounts. The lines that did not match stay in the list. Choose **Find food** on a line to search your foods with its name (on the web the amount from the line is filled in too); the line goes away once a food is added for it. Skip lines that need no food, such as water or salt to taste. Nutrition comes only from the foods you add, so check the amounts, then save the meal as usual.

### Importing a Mealie recipe

Choose **Import Mealie ingredients** in your meals library to turn a recipe into a normal editable meal. Review the ingredient-to-food matches and the amounts used for the whole dish. See [Mealie ingredient meals](/features/settings/external-providers#mealie-ingredient-meals) for setup, optional AI suggestions and nutrition sync.

You can portion an imported meal by servings or by its finished cooked weight. For example, a whole dish containing **2,400 kcal** that weighs **1,800 g** after cooking provides **600 kcal** for a **450 g** portion. Enter the cooked whole-dish weight without the pot during import; enter the grams you actually ate when logging it. Cooking water changes the weight used for portioning, while ingredient nutrition determines the total calories.

Adjust the ingredient amounts or swap a food in the meal editor for your next cooking session. Previously logged diary entries retain their saved nutrition. These local changes do not automatically update the original Mealie recipe.
