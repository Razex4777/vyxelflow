export function getCurrentAlgeriaTime(): string {
    const options: Intl.DateTimeFormatOptions = {
        timeZone: 'Africa/Algiers',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
    };

    const formatter = new Intl.DateTimeFormat('en-US', options);
    return formatter.format(new Date());
}
