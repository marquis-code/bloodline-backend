import { Module } from "@nestjs/common"
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from "@nestjs/mongoose"
import { ThrottlerModule } from "@nestjs/throttler"
import { GraphQLModule } from "@nestjs/graphql"
import { ApolloDriver, type ApolloDriverConfig } from "@nestjs/apollo"
import { DonorModule } from "./donor/donor.module"
import { PulseLeaderModule } from "./pulse-leader/pulse-leader.module"
import { AuthModule } from "./auth/auth.module"
import { NotificationModule } from "./notification/notification.module"
import { UserModule } from "./user/user.module"
import { BloodRequestModule } from "./blood-request/blood-request.module"
import { ResourceModule } from "./resource/resource.module"

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
       MongooseModule.forRootAsync({
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: async (configService: ConfigService) => ({
          uri: configService.get<string>('MONGO_URL'),
          useNewUrlParser: true,
          useUnifiedTopology: true,
        }),
      }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 10,
      },
    ]),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: "src/schema.gql",
      sortSchema: true,
      context: ({ req, res }) => ({ req, res }),
      subscriptions: {
        "graphql-ws": {
          onConnect: (context) => {
            console.log("[v0] WebSocket connected")
          },
        },
      },
    }),
    AuthModule,
    AuthModule,
    UserModule,
    DonorModule,
    PulseLeaderModule,
    BloodRequestModule,
    ResourceModule,
    NotificationModule,
  ],
})
export class AppModule {}
