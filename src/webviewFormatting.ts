export function formatWebviewMessage(message: string, ...values: unknown[]): string {
  let formatted = ''
  for (let index = 0; index < message.length; index += 1) {
    if (message[index] === '{') {
      let end = index + 1
      let valueIndex = 0
      while (end < message.length) {
        const digit = message.charCodeAt(end) - 48
        if (digit < 0 || digit > 9) break
        valueIndex = valueIndex * 10 + digit
        end += 1
      }
      if (end > index + 1 && message[end] === '}' && valueIndex < values.length) {
        const value = values[valueIndex]
        if (value !== undefined && value !== null) {
          formatted += String(value)
          index = end
          continue
        }
      }
    }
    formatted += message[index]
  }
  return formatted
}

export function getWebviewFormattingScript(): string {
  return `const format = ${formatWebviewMessage.toString()};`
}
