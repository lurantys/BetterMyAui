/** Match the degree planner's existing definition of a passing course grade. */
export function isPassingGrade(grade?: string | null): boolean {
  return !!grade && /^(?:[ABCD][+-]?|P)$/i.test(grade.trim());
}
