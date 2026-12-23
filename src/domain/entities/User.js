import Email from '../value_objects/Email';
import Password from '../value_objects/Password'; // 1. Importar Password VO
import { CountryCode } from '../value_objects/CountryCode';
import { debeAceptarLosTerminos } from '../services/aceptacionDeTerminos';
import { Gender } from '../value_objects/Gender';

class User {
  constructor({
    id,
    email,
    password, // Aunque el hashing se maneja externamente, la entidad puede poseerlo.
    first_name,
    last_name,
    alias = null, // Apodo publico opcional (BE #239)
    display_name = null, // El nombre ya resuelto por el backend: alias o nombre completo
    handicap = null, // Valor por defecto para Optional
    handicap_updated_at = null,
    created_at = null,
    updated_at = null,
    email_verified = false, // Valor por defecto para bool
    pending_email = null, // El correo nuevo, pendiente de confirmar (BE #749)
    verification_token = null,
    country_code = null, // Nacionalidad opcional del usuario
    gender = null, // Gender: 'MALE', 'FEMALE', or null
    auth_providers = [], // string[] - e.g. ['google']
    has_password = true, // boolean - false if OAuth-only user
    // Aceptación de los Términos (F3). null = el backend no lo dice (anterior
    // a la aceptación), que NO es lo mismo que «no aceptados»
    terms_accepted = null,
    terms_version_required = null,
    // La ficha de la RFEG que confirmó (23 dic 2026) y si tiene pendiente
    // confirmarla: la federación no le encuentra por su nombre
    rfeg_licence = null,
    rfeg_record_pending = false,
    domain_events = [], // Array vacío por defecto para List
  }) {
    // Validaciones básicas de la entidad. El nombre y los apellidos tienen que
    // venir, pero pueden venir vacíos: Apple solo da el nombre la primera vez, y
    // a veces ni eso; la cuenta existe y se le pide al completar el perfil (ADR-016)
    if (
      !id ||
      !email ||
      typeof first_name !== 'string' ||
      typeof last_name !== 'string'
    ) {
      throw new Error(
        'User entity requires id, email, first_name, and last_name',
      );
    }

    // Validate gender if provided
    const validGenders = [Gender.MALE, Gender.FEMALE];
    if (gender !== null && !validGenders.includes(gender)) {
      throw new Error(
        `Invalid gender: ${gender}. Must be 'MALE', 'FEMALE', or null`,
      );
    }

    this.id = id;
    this.email = email instanceof Email ? email : new Email(email);
    // 2. Modificar el password para que pueda ser una instancia de Password Value Object
    this.password = password instanceof Password ? password : password; // Si no es un VO, se asume que es la cadena (hasheada)
    this.firstName = first_name;
    this.lastName = last_name;
    this.alias = alias;
    // Lo manda resuelto el backend. El `||` de aqui NO es el fallback de
    // negocio —ese vive en el servidor—, es para los objetos que se construyen
    // en el cliente o vienen de una respuesta anterior a BE #239
    this.displayName =
      display_name || alias || `${first_name} ${last_name}`.trim();
    this.handicap = handicap;
    this.handicapUpdatedAt = handicap_updated_at; // Mantener como string de fecha o null
    this.createdAt = created_at; // Mantener como string de fecha o null
    this.updatedAt = updated_at; // Mantener como string de fecha o null
    this.emailVerified = email_verified;
    this.pendingEmail = pending_email;
    this.verificationToken = verification_token;
    // Country code es opcional: puede ser null, string o CountryCode VO
    this.countryCode = country_code
      ? country_code instanceof CountryCode
        ? country_code
        : new CountryCode(country_code)
      : null;
    this.gender = gender;
    this.authProviders = auth_providers;
    this.hasPassword = has_password;
    this.termsAccepted = terms_accepted;
    this.termsVersionRequired = terms_version_required;
    this.rfegLicence = rfeg_licence;
    this.rfegRecordPending = rfeg_record_pending === true;
    this.domainEvents = domain_events;
  }

  /** Si tiene que aceptar los Términos antes de seguir (solo con `false`). */
  mustAcceptTerms() {
    return debeAceptarLosTerminos(this);
  }

  // Ejemplo de método de negocio que podría tener una entidad
  updateHandicap(newHandicap, updatedAt) {
    // Aquí irían validaciones de negocio sobre el hándicap si las hubiera
    // Por ejemplo, que el hándicap esté en un rango válido.
    if (newHandicap !== null && (newHandicap < -10 || newHandicap > 54)) {
      throw new Error('Handicap must be between -10.0 and 54.0 or null');
    }
    this.handicap = newHandicap;
    this.handicapUpdatedAt = updatedAt; // Podría ser una fecha de JS o un string ISO
    // this.domainEvents.push(new HandicapUpdatedEvent(this.id, newHandicap, updatedAt));
  }

  // Ejemplo de método para marcar el email como verificado
  markEmailAsVerified() {
    this.emailVerified = true;
    this.verificationToken = null; // Token ya no es necesario
    // this.domainEvents.push(new EmailVerifiedEvent(this.id, this.email));
  }

  // Método para obtener un objeto plano para la persistencia o la API si es necesario
  toPersistence() {
    return {
      id: this.id,
      email: this.email.getValue(),
      // 3. Obtener el valor del Password VO si es uno, o pasar la cadena directamente
      password:
        this.password instanceof Password
          ? this.password.getValue()
          : this.password,
      first_name: this.firstName,
      last_name: this.lastName,
      alias: this.alias,
      // `display_name` NO se persiste: lo resuelve el servidor y volver a
      // guardarlo aquí sería quedarse con una copia que envejece en cuanto
      // alguien cambia su alias. Al reconstruir, el constructor lo deriva
      handicap: this.handicap,
      handicap_updated_at: this.handicapUpdatedAt,
      created_at: this.createdAt,
      updated_at: this.updatedAt,
      email_verified: this.emailVerified,
      verification_token: this.verificationToken,
      country_code: this.countryCode ? this.countryCode.value() : null,
      gender: this.gender,
      auth_providers: this.authProviders,
      has_password: this.hasPassword,
      terms_accepted: this.termsAccepted,
      terms_version_required: this.termsVersionRequired,
      // La licencia federativa NO va: es un dato que no se guarda en el dispositivo
      // domain_events no se persistirían directamente
    };
  }
}

export default User;
