export const course = {
  slug: 'python-programming', title: 'Python Programming', subtitle: 'Beginner to Intermediate',
  description: 'Learn programming fundamentals and develop practical Python skills through structured lessons, interactive coding exercises, and real-world projects.',
  cover: '/python-course.png', level: 'Beginner to Intermediate', duration: '12–15 hours', prices: { EUR: 5900, AED: 23500 }, published: true,
  outcomes: ['Write and debug clear Python programs from scratch.', 'Work with functions, collections, files, and exceptions.', 'Build three practical projects with structured feedback.', 'Earn a verifiable certificate after passing the final assessment.'],
  prerequisites: ['No prior programming experience required.', 'A web browser and time to practise.'],
  skills: ['Python', 'Problem solving', 'Data structures', 'Debugging', 'File handling', 'Project development'],
  instructor: { name: 'SkillDevz Curriculum Team', role: 'Python course authors', bio: 'The course team develops written explanations, worked examples, practical exercises, and project requirements for this demo learning path.' },
};

export const modules = [
  ['programming-fundamentals', 'Programming Fundamentals', 'Understand the instructions, values, and decisions behind a program.', 'lessons'],
  ['python-fundamentals', 'Python Fundamentals', 'Work with collections and package reusable logic into functions.', 'lessons'],
  ['working-with-python', 'Working with Python', 'Read and write files, handle errors, and use libraries.', 'lessons'],
  ['real-world-projects', 'Real-World Projects', 'Apply your skills in three small applications.', 'projects'],
  ['final-assessment', 'Final Assessment', 'Complete the timed exam and earn a certificate.', 'exam'],
].map(([slug, title, description, kind]) => ({ slug, title, description, kind }));

const section = (heading, body, code, output) => ({ heading, body, code, output });
const example = (code, output) => section('Explore a worked example', 'Predict the output before opening the exercise. Trace the code from top to bottom and identify how each value is produced.', code, output);
const test = (label, output, input = '', hidden = false, checks) => ({ label, output, input, hidden, checks });
const practice = (title, prompt, starter, reference, tests, hints, type = 'coding') => ({
  title, prompt, starter, reference, tests, hints, type, exampleOutput: tests[0].output,
  difficulty: 'Easy', passingScore: 100, attemptLimit: 0,
});
const lesson = (slug, title, description, minutes, topics, diagram, mistakes, exercise) => ({
  slug, title, description, minutes, objectives: topics.slice(0, 2).map(item => item.heading),
  sections: topics, diagram, takeaways: diagram, mistakes, tips: exercise.hints, exercise,
});

export const lessons = [
  lesson('what-is-programming', 'What Is Programming?', 'Turn an everyday task into precise instructions and run your first Python program.', 25,
    [
      section('Turn a task into precise instructions', 'A program is an ordered set of instructions that makes a computer carry out a task. Think of a shopping cart. A person knows the total should add the item prices and apply a discount. A computer needs the prices, the exact discount rule, and an instruction to display the result. That is input, processing, and output.\n\nWrite those steps in plain language first. Ask what happens if the cart is empty or a price is missing. These edge cases help turn a broad goal into a behaviour you can test.'),
      section('Understand how a computer follows Python code', 'A programming language gives developers a consistent way to express instructions. A Python runtime reads the program and carries out those instructions. Syntax is the language’s grammar. Unmatched quotes stop a program before it can display its message.\n\nTeams use Python for automation, web services, and data analysis. In this course you will solve small problems with Python and combine those skills into applications.'),
      example('print("Hello, World!")', 'Hello, World!'),
      section('Give print() a value', 'The quotes tell Python that Hello, World! is a string. The parentheses pass that value to print(), which writes it to the output console and adds a newline. Replace just the text and predict the new output before you run it.'),
    ], ['Input · item prices', 'Process · add prices', 'Output · display total'],
    ['Leaving off a closing quote or parenthesis.', 'Changing spelling or punctuation when the output must match exactly.'],
    practice('Your first Python program', 'Use print() to display exactly “Welcome to SkillDevz!” on one line. Pass the message as a quoted string.', '# Write your first Python program below.\n', 'print("Welcome to SkillDevz!")', [test('Welcome message matches', 'Welcome to SkillDevz!')], ['Start by typing print().', 'Put the entire message inside matching quotes.'])
  ),
  lesson('variables-and-data-types', 'Variables and Data Types', 'Give values names and choose types that reflect what the data represents.', 35,
    [
      section('Name values and identify their types', 'Assignment with = binds a name to a value. An int is a whole number, a float represents a fractional number, a str is text, and a bool is True or False. A string such as "20" stays text even when it contains digits.\n\nNames such as student_age explain the role of a value. Use letters, digits, and underscores, with a letter or underscore at the start.'),
      section('Convert at the boundary', 'input() returns text. Use int("20") for a whole number or float("87.5") for a decimal. A conversion such as int("eighty") raises ValueError. Validate outside information before relying on it.'),
      example('items = int("3")\nprice = 4.5\nin_stock = True\nprint(items * price)\nprint(in_stock)', '13.5\nTrue'),
    ], ['Read "20"', 'Convert with int()', 'Use the number 20'],
    ['Using "True" where a boolean is needed.', 'Adding text and a number directly.'],
    practice('Build a student profile', 'Create student_name = "Asha", student_age = 20, and student_marks = 87.5. Print each on its own line with the labels shown.', '# Assign the three values here.\n', 'student_name = "Asha"\nstudent_age = 20\nstudent_marks = 87.5\nprint(f"Name: {student_name}")\nprint(f"Age: {student_age}")\nprint(f"Marks: {student_marks}")', [test('Student profile and variables', 'Name: Asha\nAge: 20\nMarks: 87.5', '', false, { student_name: 'Asha', student_age: 20, student_marks: 87.5 })], ['Use quotes only around the name.', 'Within an f-string, put a variable name inside braces.'])
  ),
  lesson('operators', 'Operators', 'Calculate results, compare values, and combine conditions.', 35,
    [
      section('Calculate and compare values', '+, -, *, and / operate on numbers. // gives floor division, % gives the remainder, and ** raises a number to a power. Comparisons such as ==, !=, <, and >= produce booleans. = assigns a name. == compares two values.'),
      section('Combine conditions deliberately', 'A condition like 0 <= marks <= 100 checks both bounds. Use and when both conditions must hold, or when either is sufficient, and not to invert a condition. Parentheses make grouping visible. Augmented assignment such as total += 5 adds and reassigns.'),
      example('total = 7\ntotal += 2\nprint(total % 4)\nprint(total >= 8 and total < 10)', '1\nTrue'),
    ], ['Operands', 'Operator', 'Result'], ['Using = in place of ==.', 'Assuming / produces an integer.'],
    practice('Build a simple calculator', 'Read two integers on separate lines. Display their sum, difference, and product with the labels shown. Keep the input order when subtracting.', 'left = int(input())\nright = int(input())\n# Print the three results.\n', 'left = int(input())\nright = int(input())\nprint(f"Sum: {left + right}")\nprint(f"Difference: {left - right}")\nprint(f"Product: {left * right}")', [test('Positive integers', 'Sum: 10\nDifference: 4\nProduct: 21', '7\n3'), test('Another input', 'Sum: -2\nDifference: -6\nProduct: -8', '-4\n2', true)], ['Use a separate print() for each calculation.'])
  ),
  lesson('conditional-statements', 'Conditional Statements', 'Make a program choose what to do using if, elif, and else.', 35,
    [
      section('Choose one path with a branch', 'An if statement runs its indented block when the condition is true. An elif checks another condition if previous conditions failed. An else handles the remaining cases. The first matching branch wins.'),
      section('Check the boundary explicitly', 'If a passing grade starts at 70, 70 itself should pass. For input validation, check the valid range before classifying the value. An indented if inside the validated branch can express a second decision.'),
      example('temperature = 18\nif temperature >= 25:\n    print("Warm")\nelif temperature >= 15:\n    print("Mild")\nelse:\n    print("Cool")', 'Mild'),
    ], ['Check input', 'Compare against threshold', 'Display the category'], ['Ordering a broad condition before a specific one.', 'Using > at an inclusive threshold.'],
    practice('Pass or fail', 'Read an integer mark. Print Pass for marks of 70 or higher. Otherwise print Fail. Assume a mark from 0 to 100.', 'marks = int(input())\n# Branch on the pass threshold.\n', 'marks = int(input())\nif marks >= 70:\n    print("Pass")\nelse:\n    print("Fail")', [test('Passing boundary', 'Pass', '70'), test('Below the boundary', 'Fail', '69', true), test('Above the boundary', 'Pass', '100', true)], ['Use >= so the cutoff counts as passing.'])
  ),
  lesson('loops', 'Loops', 'Repeat a process over a sequence or while a condition holds.', 40,
    [
      section('Choose between for and while', 'A for loop handles each item in a sequence. range(1, 4) produces 1, 2, and 3. A while loop repeats while a condition stays true. Change the loop state each time so the condition can eventually become false.'),
      section('Skip an item or stop early', 'continue skips the rest of the current iteration. break exits the innermost loop. A loop inside another loop is useful for grids, such as iterating through columns for every row.'),
      example('for number in range(1, 6):\n    if number % 2 == 0:\n        continue\n    print(number)', '1\n3\n5'),
    ], ['Take an item', 'Run the body', 'Move to the next item'], ['Including the stop index in your prediction.', 'Forgetting to update a while counter.'],
    practice('Generate a multiplication table', 'Read an integer. Print five rows showing its products with 1 through 5. Match the format “3 x 1 = 3”.', 'number = int(input())\n# Repeat from 1 through 5.\n', 'number = int(input())\nfor multiplier in range(1, 6):\n    print(f"{number} x {multiplier} = {number * multiplier}")', [test('Table for three', '3 x 1 = 3\n3 x 2 = 6\n3 x 3 = 9\n3 x 4 = 12\n3 x 5 = 15', '3'), test('Table for six', '6 x 1 = 6\n6 x 2 = 12\n6 x 3 = 18\n6 x 4 = 24\n6 x 5 = 30', '6', true)], ['Stop the range at 6 to include 5.'])
  ),
  lesson('strings', 'Strings and String Operations', 'Clean and transform text using indexing, slices, and methods.', 35,
    [
      section('Select part of a string', 'A string is an immutable sequence of characters. Index 0 is the first character. Index -1 is the last. In text[start:stop], the stop index is excluded. Slicing beyond the string is safe, but an invalid single index raises IndexError.'),
      section('Clean and transform text', 'strip() removes leading and trailing whitespace. lower() and upper() return a string in the chosen case. replace() also returns a new value. Save the return value or use it directly.'),
      example('label = "  SkillDevz  ".strip().lower()\nprint(label[:5])\nprint(f"Length: {len(label)}")', 'skill\nLength: 9'),
    ], ['Raw string', 'Clean and normalise', 'Format the result'], ['Calling strip() and ignoring the return value.', 'Assuming len() ignores whitespace.'],
    practice('Normalise a username', 'Read one line. Remove leading and trailing whitespace, convert to lowercase, and print it. Print its first three characters on a second line.', 'username = input()\n# Clean and display the username.\n', 'username = input().strip().lower()\nprint(username)\nprint(username[:3])', [test('Mixed case with spaces', 'skilldevz\nski', '  SkillDevz  '), test('Short username', 'po\npo', 'PO', true)], ['Chain strip() and lower().', 'Use a slice so short names still work.'])
  ),
  lesson('lists', 'Lists and List Operations', 'Store ordered values, change them, and aggregate a collection.', 40,
    [
      section('Create and change an ordered list', 'A list holds a sequence of values. append() adds an item, pop() removes an item and returns it, and indexed assignment replaces an existing value. Index 0 represents the first item.'),
      section('Transform the whole collection', 'Use sum(numbers) for a total and len(numbers) for the count. sorted(numbers) creates a sorted copy. numbers.sort() changes the original and returns None. Comprehensions combine iteration and transformation into one expression.'),
      example('scores = [82, 73, 91]\nscores.append(86)\nprint(sorted(scores))\nprint(sum(scores))', '[73, 82, 86, 91]\n332'),
    ], ['Split input', 'Convert items', 'Process the list'], ['Assigning the result of sort() back to the list.', 'Summing strings instead of integers.'],
    practice('Summarise scores', 'Read space-separated integers, make a list, then print the sorted list and its sum.', 'scores = [int(value) for value in input().split()]\n# Print the sorted list and the total.\n', 'scores = [int(value) for value in input().split()]\nprint(sorted(scores))\nprint(sum(scores))', [test('Unsorted scores', '[70, 80, 90]\n240', '90 70 80'), test('Duplicates and negatives', '[-2, 5, 5]\n8', '5 -2 5', true)], ['sorted(scores) preserves the input list.'], 'fill-in')
  ),
  lesson('tuples-and-sets', 'Tuples and Sets', 'Model fixed records and remove duplicates with the right collection.', 35,
    [
      section('Use a tuple for a fixed record', 'A tuple preserves order and cannot be changed by index. It suits a coordinate pair or other fixed record. A single-item tuple needs a trailing comma, as in (3,). Unpacking binds each element to a separate name.'),
      section('Use a set for unique values', 'A set stores distinct hashable elements. Use set() to create an empty set. Union combines values, intersection finds overlap, and difference finds items missing from another set. Sort a set before displaying it when output order matters.'),
      example('point = (4, 6)\nx, y = point\ntags = {"python", "code", "python"}\nprint(x + y)\nprint(sorted(tags))', "10\n['code', 'python']"),
    ], ['Repeated items', 'Unique set', 'Sorted display'], ['Creating an empty dict with {} when a set is needed.', 'Depending on a set’s iteration order.'],
    practice('Count unique tags', 'Read a space-separated list of tags. Print the number of distinct tags, then print them sorted and separated by spaces.', 'tags = input().split()\n# Keep each tag once.\n', 'tags = set(input().split())\nprint(len(tags))\nprint(" ".join(sorted(tags)))', [test('Repeated tags', '3\ncode python study', 'study python code python'), test('Single unique tag', '1\nhello', 'hello hello', true)], ['set(iterable) keeps unique elements.', 'join() combines sorted strings.'])
  ),
  lesson('dictionaries', 'Dictionaries', 'Look up values by key and build a frequency counter.', 40,
    [
      section('Give each value a key', 'A dict associates unique keys with values. For a student record, "name" and "score" make useful keys. Assigning to an existing key replaces its value. Accessing an absent key with brackets raises KeyError.'),
      section('Build a counter with a default', 'Read an item, get its current count or use 0, and store the count plus one. Use items() when you need pairs of keys and values. To print them alphabetically, iterate over sorted(counts).'),
      example('counts = {}\nfor word in ["cat", "dog", "cat"]:\n    counts[word] = counts.get(word, 0) + 1\nprint(counts["cat"])', '2'),
    ], ['Read key', 'Look up count or default', 'Store incremented count'], ['Looking up a missing key with brackets.', 'Using a mutable list as a key.'],
    practice('Count words', 'Read space-separated lowercase words. Print one line per word in alphabetical order using “word: count”.', 'counts = {}\nfor word in input().split():\n    # Update the count here.\n    pass\n', 'counts = {}\nfor word in input().split():\n    counts[word] = counts.get(word, 0) + 1\nfor word in sorted(counts):\n    print(f"{word}: {counts[word]}")', [test('Repeated fruit names', 'apple: 2\npear: 1', 'pear apple apple'), test('New vocabulary', 'one: 2\ntwo: 2', 'two one two one', true)], ['Use 0 for keys that have never appeared.'])
  ),
  lesson('functions', 'Functions', 'Extract reusable behaviour with parameters and return values.', 45,
    [
      section('Define a named operation', 'def introduces a function. Parameters receive values from the caller. A return statement sends a result back and ends the function. Without an explicit return value, a function returns None.'),
      section('Keep variables local to the work', 'Names assigned inside a function are ordinarily local. Pass required values as arguments. Return the result so the caller can reuse, log, or test it. A print inside a function writes to the output console.'),
      example('def subtotal(price, quantity):\n    return price * quantity\n\namount = subtotal(4, 3)\nprint(amount)', '12'),
    ], ['Arguments', 'Function body', 'Return value'], ['Calling a function before its definition runs.', 'Confusing return with print.'],
    practice('Fix a reusable average function', 'Fix average() so it returns the average of two numbers. Read two integers on one line and print the result with one decimal place.', 'def average(first, second):\n    return first + second / 2\n\nfirst, second = map(int, input().split())\nprint(f"{average(first, second):.1f}")\n', 'def average(first, second):\n    return (first + second) / 2\n\nfirst, second = map(int, input().split())\nprint(f"{average(first, second):.1f}")', [test('Average of even values', '5.0', '2 8'), test('Fractional average', '-0.5', '-2 1', true)], ['Add parentheses around the numerator.'], 'debugging')
  ),
  lesson('file-handling', 'File Handling', 'Use context managers to read and write text files in a workspace.', 45,
    [
      section('Open a file with the right mode', 'The default file mode is "r" for reading. Mode "w" writes and replaces the contents. Mode "a" appends. Specify an encoding when your application owns the file format.'),
      section('Close a file automatically with with', 'A with statement closes the file when the block exits, including when an exception occurs. Use read() for a small file or iterate over lines to avoid loading a large file all at once. Use the handle inside the block.'),
      example('with open("note.txt", "w", encoding="utf-8") as note:\n    note.write("Write, then read.")\nwith open("note.txt", encoding="utf-8") as note:\n    print(note.read())', 'Write, then read.'),
    ], ['Open', 'Read or write', 'Close automatically'], ['Reading the handle after the with block.', 'Using write mode when append was intended.'],
    practice('Round-trip a note', 'Read a line, save it to note.txt with UTF-8, then open the file again for reading and display its full contents.', 'message = input()\n# Write the note, reopen it, then print it.\n', 'message = input()\nwith open("note.txt", "w", encoding="utf-8") as note:\n    note.write(message)\nwith open("note.txt", encoding="utf-8") as note:\n    print(note.read())', [test('A note', 'Remember to practise', 'Remember to practise'), test('Unicode note', 'Café plan', 'Café plan', true)], ['Use two with blocks with different modes.'])
  ),
  lesson('exception-handling', 'Exception Handling', 'Handle expected failures while preserving error information.', 40,
    [
      section('Catch a specific error', 'Place a risk-prone operation in a small try block. Catch only errors you know how to handle. int("hello") raises ValueError, and division by zero raises ZeroDivisionError.'),
      section('Make the next action clear', 'An else block runs when the try block succeeds. A finally block runs when leaving the try structure and is useful for cleanup. A generic except can hide a mistake you need to fix.'),
      example('try:\n    age = int("six")\nexcept ValueError:\n    print("Enter a whole number")\nelse:\n    print(age)', 'Enter a whole number'),
    ], ['Try the operation', 'Handle expected error', 'Continue or report'], ['Silently ignoring errors.', 'Converting input outside the block that handles it.'],
    practice('Divide safely', 'Read two separate lines as integers and print their division result. Print “Invalid number” for invalid input or “Cannot divide by zero” for a zero divisor.', '# Read, convert, and divide inside a try block.\n', 'try:\n    first = int(input())\n    second = int(input())\n    print(first / second)\nexcept ValueError:\n    print("Invalid number")\nexcept ZeroDivisionError:\n    print("Cannot divide by zero")', [test('Valid division', '4.0', '8\n2'), test('Zero divisor', 'Cannot divide by zero', '8\n0', true), test('Invalid integer', 'Invalid number', 'eight\n2', true)], ['Handle each exception type in its own except block.'])
  ),
  lesson('modules-and-packages', 'Modules and Packages', 'Reuse code through imports and the standard library.', 40,
    [
      section('Import reusable code', 'A Python file can serve as a module. import math loads a module and gives access to names such as math.sqrt. A package organises related modules. The standard library ships with Python and includes math, csv, and datetime.'),
      section('Keep imports easy to understand', 'Put imports near the top. Qualified names such as math.ceil show the source of a function. Giving a script the name math.py can accidentally shadow the standard library module.'),
      example('import math\n\nprint(math.sqrt(49))\nprint(math.ceil(4.1))', '7.0\n5'),
    ], ['Import a module', 'Locate a function', 'Use the result'], ['Giving a script the same name as a module you need.', 'Calling a qualified name before importing.'],
    practice('Count boxes for an order', 'Read one integer for the number of items and one for the positive capacity of a box. Use math.ceil to print how many boxes are needed.', 'import math\n\nitems = int(input())\ncapacity = int(input())\n# Round upward.\n', 'import math\n\nitems = int(input())\ncapacity = int(input())\nprint(math.ceil(items / capacity))', [test('A partially filled box', '4', '13\n4'), test('Exact fit', '3', '12\n4', true)], ['A partial box counts as a whole box.'])
  ),
  lesson('external-libraries', 'Working with External Libraries', 'Learn how dependencies work and practise reading a library API with portable data.', 45,
    [
      section('Install dependencies into a project environment', 'Libraries such as requests are maintained outside the standard library. On a development machine, create an environment with python -m venv .venv and use that environment’s Python with python -m pip install requests. Record tested versions in the project’s dependency manifest.'),
      section('Read a library contract before calling it', 'Check the argument types, result types, and possible errors. A parser can reject malformed input. This challenge uses the standard json module to apply the same idea in a workspace without network access.'),
      example('import json\n\nrecord = json.loads(\'{"name": "Rio", "points": 9}\')\nprint(record["name"])\nprint(record["points"] + 1)', 'Rio\n10'),
    ], ['Read API documentation', 'Parse the structured data', 'Use the returned object'], ['Installing global packages for every project.', 'Treating parsed JSON as if it were still raw text.'],
    practice('Read a library response', 'Read a JSON object with a string field name and an integer field points. Parse it with json.loads() and print “<name>: <points> points”.', 'import json\n\nraw = input()\n# Parse the record and print the fields.\n', 'import json\n\nraw = input()\nrecord = json.loads(raw)\nprint(f"{record[\'name\']}: {record[\'points\']} points")', [test('A player record', 'Rio: 9 points', '{"name":"Rio","points":9}'), test('Another player', 'Kai: 25 points', '{"name":"Kai","points":25}', true)], ['json.loads() returns the equivalent Python value.'])
  ),
];

const project = (slug, title, description, requirements, steps, criteria, exercise) => ({
  slug, title, description, requirements, steps, criteria, minutes: 90,
  objectives: requirements, takeaways: criteria, mistakes: ['Test both the sample and a different input before submitting.'],
  tips: ['Compare your result with a hand-worked example.'], diagram: ['Read records', 'Model and process', 'Format a report'],
  sections: [section('Project brief', description), section('Plan the program', steps.join('\n\n'))],
  ...exercise, title, difficulty: 'Project',
});
export const projects = [
  project('student-grades', 'Student Grade Management System', 'Read a class roster, calculate an average, and identify the student with the highest mark.',
    ['Read a count and one name and integer score per line.', 'Print the mean to one decimal place and the top student’s name.'],
    ['Read the record count and parse each line with split().', 'Store the names and calculate the average and maximum.', 'Format the two report lines.'],
    ['Correct average and formatting.', 'Correct top student for different rosters.'],
    practice('Grade report', 'Read N, then N lines like “Asha 90”. Print “Average: <number>” with one decimal place, then “Top: <name>”. Names are single words. The highest score is unique.', 'count = int(input())\n# Read the roster and print the report.\n', 'count = int(input())\nrecords = {}\nfor _ in range(count):\n    name, mark = input().split()\n    records[name] = int(mark)\nprint(f"Average: {sum(records.values()) / count:.1f}")\nprint(f"Top: {max(records, key=records.get)}")', [test('Three-student roster', 'Average: 80.0\nTop: Asha', '3\nAsha 90\nRio 80\nKai 70'), test('Different roster', 'Average: 70.5\nTop: Sam', '2\nSam 95\nPat 46', true)], ['max(records, key=records.get) compares scores.'])
  ),
  project('expense-tracker', 'Personal Expense Tracker', 'Aggregate whole-unit expenses by category and produce a sorted report.',
    ['Read the number of entries and category/amount pairs.', 'Combine repeated categories.', 'Print sorted category totals and the grand total.'],
    ['Create an empty dictionary of totals.', 'Read each transaction and add it to the category total.', 'Sort the category names before displaying the report.'],
    ['Duplicate categories are aggregated.', 'Totals and display order match the requested output.'],
    practice('Expense report', 'Read N, then N lines like “food 25”. Print each category alphabetically as “category: amount”, then print “Total: amount”.', 'count = int(input())\n# Aggregate and print expenses.\n', 'count = int(input())\ntotals = {}\nfor _ in range(count):\n    category, amount = input().split()\n    totals[category] = totals.get(category, 0) + int(amount)\nfor category in sorted(totals):\n    print(f"{category}: {totals[category]}")\nprint(f"Total: {sum(totals.values())}")', [test('Expenses in two categories', 'food: 35\ntravel: 15\nTotal: 50', '3\nfood 25\ntravel 15\nfood 10'), test('No entries', 'Total: 0', '0', true)], ['The sum of an empty collection is 0.'])
  ),
  project('contact-manager', 'Simple Contact Management Application', 'Store contacts by name and respond to lookup requests.',
    ['Read a set of names and phone numbers.', 'Preserve phone values as strings, including leading zeros.', 'Look up multiple names and handle missing contacts.'],
    ['Populate a dictionary using the name as the key.', 'Read the query count and process one lookup per line.', 'Use a default message for absent names.'],
    ['Correct results for existing and absent contacts.', 'Preserved phone values and query order.'],
    practice('Contact lookup', 'Read N, then N lines like “Asha 01234”. Read Q, then Q names. For each name print its number or “Not found”, on a separate line.', 'count = int(input())\n# Store contacts, then answer Q lookups.\n', 'count = int(input())\ncontacts = {}\nfor _ in range(count):\n    name, phone = input().split()\n    contacts[name] = phone\nqueries = int(input())\nfor _ in range(queries):\n    print(contacts.get(input(), "Not found"))', [test('Existing and missing contacts', '01234\nNot found\n55678', '2\nAsha 01234\nKai 55678\n3\nAsha\nRio\nKai'), test('Empty address book', 'Not found', '0\n1\nPat', true)], ['Keep phone numbers as text to preserve leading zeros.'])
  ),
];
