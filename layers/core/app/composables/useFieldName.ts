// What a changed field is called mid-sentence in a history: the module's word for it
// (`<module>.history-fields.<field>`, lower case) where it has one, else "startsAt" as "starts at".
export function useFieldName(recordType: string) {
  const { t, te } = useT()
  const module = recordType.split('.')[0]
  return (field: string) => {
    const key = `${module}.history-fields.${field}`
    if (te(key)) return t(key)
    return field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
  }
}
