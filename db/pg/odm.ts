import { Connection, type ModelStatic } from './model';
import { Mixed, Schema as SchemaClass } from './schema';
import { ObjectId as ObjectIdClass } from './values';

export { Connection, Document, Query, type Model } from './model';
export { CastError, ValidationError } from './schema';
export { Client, Collection, Db, DuplicateKeyError } from './driver';

export const Schema = SchemaClass;
export type Schema<T = any> = SchemaClass<T>;

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace Types {
	export const ObjectId = ObjectIdClass;
	export type ObjectId = ObjectIdClass;
}
export { Mixed };

export const connection = new Connection();
export const models: Record<string, ModelStatic> = connection.models;
export const model = <_T = any>(name: string, schema?: SchemaClass, collection?: string): ModelStatic => connection.model(name, schema, collection);
export const connect = (url: string, options: { dbName: string; max?: number }) => connection.open(url, options);
export const disconnect = () => connection.close();

export const isObjectIdOrHexString = (value: unknown): boolean => ObjectIdClass.isValid(value);
export const isValidObjectId = (value: unknown): boolean => ObjectIdClass.isValid((value as any)?._id ?? value);
