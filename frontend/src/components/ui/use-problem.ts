import { useState, type FormEvent } from 'react'

function explain({ validity, validationMessage, minLength, inputMode, type }: HTMLInputElement) {
  if (validity.valueMissing) return 'Fill in this field.'
  if (validity.typeMismatch && type === 'email') return 'Enter an email like name@example.com.'
  if (validity.tooShort) return inputMode === 'numeric' ? 'Enter the whole number.' : `Enter at least ${minLength} characters.`
  if (validity.patternMismatch) return 'Check the format.'
  return validationMessage
}

/** Shows our own message under a wrong field instead of the small bubble of the browser. It goes away when the text changes. */
export function useProblem(text: string) {
  const [problem, setProblem] = useState<{ text: string; message: string } | null>(null)
  return {
    problem: problem?.text === text ? problem.message : undefined,
    onInvalid: (event: FormEvent<HTMLInputElement>) => {
      event.preventDefault()
      const input = event.currentTarget
      setProblem({ text, message: explain(input) })
      const first = [...(input.form?.elements ?? [])].find((field) => field instanceof HTMLInputElement && !field.validity.valid)
      if (first === input) input.focus()
    },
  }
}
