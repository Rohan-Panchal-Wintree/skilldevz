const previousCovers = new Map([
  ['python-programming', '/python-course.png'],
  ['business-analytics', '/analytics-course.png'],
  ['project-management-fundamentals', '/project-management.png'],
  ['digital-marketing-foundations', '/digital-marketing.png'],
  ['workplace-communication', '/project-management.png'],
  ['spreadsheet-essentials', '/analytics-course.png'],
  ['sql-for-data-analysis', '/python-course.png'],
  ['data-visualisation', '/analytics-course.png'],
  ['full-stack-web-development', '/python-course.png'],
  ['business-strategy-capstone', '/project-management.png'],
]);

export function withCourseCover(course) {
  const previous = previousCovers.get(course.slug);
  return previous && course.cover === previous ? { ...course, cover: `/course-covers/${course.slug}.jpg` } : course;
}
