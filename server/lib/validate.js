const { HttpError } = require('./auth');

/**
 * Controlli sugli input, in un posto solo.
 *
 * Ogni funzione o restituisce un valore ripulito o lancia un HttpError con il
 * messaggio giusto: chi la chiama non deve mai chiedersi se il dato e' valido,
 * perche' se lo fosse stato la riga successiva non verrebbe eseguita.
 */

function text(value, field, { max = 200, min = 1 } = {}) {
    const clean = typeof value === 'string' ? value.trim() : '';
    if (clean.length < min) throw new HttpError(400, `Il campo "${field}" e' obbligatorio.`);
    if (clean.length > max) throw new HttpError(400, `Il campo "${field}" supera i ${max} caratteri.`);
    return clean;
}

function email(value) {
    const clean = text(value, 'email', { max: 320 }).toLowerCase();
    // Volutamente permissiva: l'unico controllo che dimostra davvero che un
    // indirizzo esiste e' mandarci un messaggio. Una regex severa rifiuta
    // indirizzi validi e non ferma quelli finti.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        throw new HttpError(400, 'Indirizzo email non valido.');
    }
    return clean;
}

function password(value) {
    if (typeof value !== 'string' || value.length < 8) {
        throw new HttpError(400, 'La password deve avere almeno 8 caratteri.');
    }
    // bcrypt tronca oltre i 72 byte: senza questo controllo, due password
    // lunghe e diverse dal 73esimo carattere in poi risulterebbero uguali.
    if (Buffer.byteLength(value) > 72) {
        throw new HttpError(400, 'La password e\' troppo lunga (massimo 72 byte).');
    }
    return value;
}

function position(value) {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 0) {
        throw new HttpError(400, 'position deve essere un intero non negativo.');
    }
    return number;
}

module.exports = { text, email, password, position };
