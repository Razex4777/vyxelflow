export function getCurrentDateTime(): string {
    const options: Intl.DateTimeFormatOptions = {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
    };

    const formatter = new Intl.DateTimeFormat('en-US', options);
    return formatter.format(new Date());
}

export function buildDateContext(): string {
    return `--- CURRENT DATE/TIME ---
Local time: ${getCurrentDateTime()}`;
}
